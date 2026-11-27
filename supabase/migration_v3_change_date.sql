-- ============================================================================
-- NR Gear Migration v3: User Change Date (Reschedule Project) with Conflict Check
-- SAFE FOR EXISTING LIVE DATABASE (no DROP statements, zero data loss!)
-- Run once in Supabase Dashboard > SQL Editor > New query > Run
-- ============================================================================

create or replace function public.change_project_dates(
  p_project_id uuid,
  p_start_date date,
  p_end_date date,
  p_equipment_ids uuid[],
  p_reason text default null
)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_project public.projects%rowtype;
  v_unique_ids uuid[];
  v_eq_id uuid;
  v_equip public.equipment%rowtype;
  v_conflict public.loans%rowtype;
  v_existing_loan public.loans%rowtype;
  v_removed_eq_id uuid;
  v_next_desc text;
  v_reschedule_note text;
  v_kept integer := 0;
  v_added integer := 0;
  v_removed integer := 0;
begin
  if p_start_date is null or p_end_date is null or p_end_date < p_start_date then
    raise exception 'End date must be on or after start date.';
  end if;

  select array_agg(distinct x) into v_unique_ids
  from unnest(coalesce(p_equipment_ids, array[]::uuid[])) as x
  where x is not null;

  if v_unique_ids is null or array_length(v_unique_ids, 1) = 0 then
    raise exception 'Please select at least one available equipment item for the new dates.';
  end if;

  select * into v_project from public.projects where id = p_project_id for update;
  if not found then
    raise exception 'Project not found.';
  end if;

  if v_project.user_id <> auth.uid() and not public.is_admin() then
    raise exception 'You can only change dates on your own projects.';
  end if;

  if not exists (
    select 1 from public.loans
    where project_id = p_project_id
      and status in ('Pending Approval', 'Approved')
  ) then
    raise exception 'Only projects with Pending or Approved items can change dates.';
  end if;

  -- Validate every selected equipment against Maintenance and ANY other project's
  -- Pending Approval, Approved, or Return Requested bookings on the new dates.
  foreach v_eq_id in array v_unique_ids loop
    select * into v_equip from public.equipment where id = v_eq_id for update;
    if not found then
      raise exception 'Selected equipment was not found.';
    end if;

    if v_equip.status = 'Maintenance' then
      raise exception 'Equipment "%" is currently in Maintenance and cannot be selected.', v_equip.name;
    end if;

    select * into v_conflict
    from public.loans
    where equipment_id = v_eq_id
      and coalesce(project_id, '00000000-0000-0000-0000-000000000000'::uuid) <> p_project_id
      and status in ('Pending Approval', 'Approved', 'Return Requested')
      and start_date <= p_end_date
      and end_date >= p_start_date
    limit 1;

    if found then
      raise exception 'Date conflict on "%": already requested/booked by % (% to %).',
        v_equip.name, v_conflict.used_by_name, v_conflict.start_date, v_conflict.end_date;
    end if;
  end loop;

  -- Build reschedule note
  v_reschedule_note := format(
    '[Date Changed: %s – %s -> %s – %s%s]',
    v_project.start_date,
    v_project.end_date,
    p_start_date,
    p_end_date,
    case when nullif(trim(p_reason), '') is not null then ' · ' || trim(p_reason) else '' end
  );
  v_next_desc := trim(v_project.description) || E'\n' || v_reschedule_note;

  -- Update parent project dates & description
  update public.projects
  set start_date = p_start_date,
      end_date = p_end_date,
      description = v_next_desc
  where id = p_project_id;

  -- Cancel active project items that were NOT kept (e.g. conflicted or deselected)
  for v_removed_eq_id in
    select equipment_id from public.loans
    where project_id = p_project_id
      and status in ('Pending Approval', 'Approved')
      and not (equipment_id = any(v_unique_ids))
  loop
    update public.loans
    set status = 'Rejected',
        rejection_reason = format('Removed during date change to %s – %s (unavailable or deselected).', p_start_date, p_end_date)
    where project_id = p_project_id
      and equipment_id = v_removed_eq_id
      and status in ('Pending Approval', 'Approved');

    perform public.sync_equipment_live_status(v_removed_eq_id);
    v_removed := v_removed + 1;
  end loop;

  -- Update kept items (reset to Pending Approval for Admin re-approval) & insert replacement items
  foreach v_eq_id in array v_unique_ids loop
    select * into v_existing_loan
    from public.loans
    where project_id = p_project_id
      and equipment_id = v_eq_id
      and status in ('Pending Approval', 'Approved')
    limit 1;

    if found then
      update public.loans
      set start_date = p_start_date,
          end_date = p_end_date,
          project_notes = v_next_desc,
          status = 'Pending Approval',
          reviewed_by = null,
          reviewed_by_name = null,
          reviewed_at = null,
          rejection_reason = null
      where id = v_existing_loan.id;

      perform public.sync_equipment_live_status(v_eq_id);
      v_kept := v_kept + 1;
    else
      insert into public.loans (
        project_id,
        project_title,
        equipment_id,
        user_id,
        used_by_name,
        requested_by_name,
        requester_department,
        start_date,
        end_date,
        project_notes,
        status
      ) values (
        v_project.id,
        v_project.title,
        v_eq_id,
        v_project.user_id,
        v_project.used_by_name,
        v_project.requested_by_name,
        v_project.requester_department,
        p_start_date,
        p_end_date,
        v_next_desc,
        'Pending Approval'
      );
      v_added := v_added + 1;
    end if;
  end loop;

  return json_build_object(
    'success', true,
    'kept_count', v_kept,
    'added_count', v_added,
    'removed_count', v_removed
  );
end;
$$;
