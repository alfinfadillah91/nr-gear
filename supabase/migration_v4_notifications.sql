-- ============================================================================
-- NR Gear Migration v4: Real-Time In-App Notification System
-- SAFE FOR EXISTING LIVE DATABASE (keeps all equipment, photos & users intact!)
-- Run once in Supabase Dashboard > SQL Editor > New query > Run
-- ============================================================================

-- 1. Notifications Table
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  link text not null default '/',
  project_id uuid references public.projects(id) on delete set null,
  loan_id uuid references public.loans(id) on delete set null,
  actor_name text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_recipient_created
  on public.notifications(recipient_id, created_at desc);

create index if not exists idx_notifications_unread
  on public.notifications(recipient_id)
  where is_read = false;

-- 2. RLS Policies for Notifications
alter table public.notifications enable row level security;

drop policy if exists "Users can view own notifications" on public.notifications;
create policy "Users can view own notifications"
  on public.notifications for select to authenticated
  using (auth.uid() = recipient_id);

drop policy if exists "Users can update own notifications" on public.notifications;
create policy "Users can update own notifications"
  on public.notifications for update to authenticated
  using (auth.uid() = recipient_id);

drop policy if exists "Users can delete own notifications" on public.notifications;
create policy "Users can delete own notifications"
  on public.notifications for delete to authenticated
  using (auth.uid() = recipient_id);

-- 3. Enable Realtime on notifications table
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;

-- 4. Helper: Notify all Admins
create or replace function public.notify_all_admins(
  p_type text,
  p_title text,
  p_message text,
  p_link text default '/admin',
  p_project_id uuid default null,
  p_loan_id uuid default null,
  p_actor_name text default null
)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (
    recipient_id,
    type,
    title,
    message,
    link,
    project_id,
    loan_id,
    actor_name
  )
  select
    p.id,
    p_type,
    p_title,
    p_message,
    p_link,
    p_project_id,
    p_loan_id,
    p_actor_name
  from public.profiles p
  where p.role = 'admin';
end;
$$;

-- 5. Trigger: Notify Admins automatically when a new Project is submitted
create or replace function public.handle_project_created_notification()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_all_admins(
    'project_submitted',
    'New Project Request: ' || new.title,
    format('%s submitted a project (%s – %s). Tap to review & approve.', new.used_by_name, new.start_date, new.end_date),
    '/admin',
    new.id,
    null,
    new.requested_by_name
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_project_created on public.projects;
create trigger trg_notify_project_created
after insert on public.projects
for each row execute function public.handle_project_created_notification();

-- 6. Internal helper for single-loan approval (keeps public.approve_loan 1-arg signature clean)
create or replace function public.approve_loan_internal(
  p_loan_id uuid,
  p_notify boolean default true
)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
  v_equip public.equipment%rowtype;
  v_admin_name text;
  v_conflict public.loans%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can approve equipment requests.';
  end if;

  select full_name into v_admin_name from public.profiles where id = auth.uid();
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then
    raise exception 'Equipment request not found.';
  end if;
  if v_loan.status <> 'Pending Approval' then
    raise exception 'This request has already been processed.';
  end if;

  select * into v_equip from public.equipment where id = v_loan.equipment_id for update;
  if v_equip.status = 'Maintenance' then
    raise exception 'Equipment is currently in Maintenance and cannot be approved.';
  end if;

  select * into v_conflict
  from public.loans
  where equipment_id = v_loan.equipment_id
    and id <> v_loan.id
    and status in ('Approved', 'Return Requested')
    and start_date <= v_loan.end_date
    and end_date >= v_loan.start_date
  limit 1;

  if found then
    raise exception 'Date conflict: already booked by % (% to %).',
      v_conflict.used_by_name, v_conflict.start_date, v_conflict.end_date;
  end if;

  update public.loans
  set status = 'Approved',
      reviewed_by = auth.uid(),
      reviewed_by_name = v_admin_name,
      reviewed_at = now()
  where id = p_loan_id;

  perform public.sync_equipment_live_status(v_loan.equipment_id);

  if p_notify then
    insert into public.notifications (
      recipient_id, type, title, message, link, project_id, loan_id, actor_name
    ) values (
      v_loan.user_id,
      'loan_approved',
      'Equipment Approved: ' || v_equip.name,
      format('%s approved %s for "%s" (%s – %s).', coalesce(v_admin_name, 'Admin'), v_equip.name, coalesce(nullif(v_loan.project_title, ''), 'your project'), v_loan.start_date, v_loan.end_date),
      '/pemakaian',
      v_loan.project_id,
      v_loan.id,
      v_admin_name
    );
  end if;

  return json_build_object('success', true);
end;
$$;

-- 7. Updated RPC: Approve single item -> notifies User
create or replace function public.approve_loan(p_loan_id uuid)
returns json language plpgsql security definer set search_path = public as $$
begin
  return public.approve_loan_internal(p_loan_id, true);
end;
$$;

-- 8. Updated RPC: Approve all items in project -> 1 consolidated notification to User
create or replace function public.approve_project_all(p_project_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_project public.projects%rowtype;
  v_admin_name text;
  v_loan_id uuid;
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can approve project requests.';
  end if;

  select full_name into v_admin_name from public.profiles where id = auth.uid();
  select * into v_project from public.projects where id = p_project_id;

  for v_loan_id in
    select id from public.loans
    where project_id = p_project_id and status = 'Pending Approval'
    order by created_at asc
  loop
    perform public.approve_loan_internal(v_loan_id, false);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'No pending items left in this project.';
  end if;

  if v_project.id is not null then
    insert into public.notifications (
      recipient_id, type, title, message, link, project_id, loan_id, actor_name
    ) values (
      v_project.user_id,
      'loan_approved',
      'Project Approved: ' || v_project.title,
      format('%s approved all %s equipment item(s) for "%s" (%s – %s).', coalesce(v_admin_name, 'Admin'), v_count, v_project.title, v_project.start_date, v_project.end_date),
      '/pemakaian',
      v_project.id,
      null,
      v_admin_name
    );
  end if;

  return json_build_object('success', true, 'approved_count', v_count);
end;
$$;

-- 9. Updated RPC: Reject single item -> notifies User
create or replace function public.reject_loan(p_loan_id uuid, p_reason text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_admin_name text;
  v_loan public.loans%rowtype;
  v_equip_name text;
  v_reason text;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can reject equipment requests.';
  end if;

  select full_name into v_admin_name from public.profiles where id = auth.uid();
  select * into v_loan from public.loans where id = p_loan_id and status = 'Pending Approval' for update;
  if not found then
    raise exception 'Request not found or already processed.';
  end if;

  select name into v_equip_name from public.equipment where id = v_loan.equipment_id;
  v_reason := coalesce(nullif(trim(p_reason), ''), 'Schedule conflict or gear reserved for another shoot.');

  update public.loans
  set status = 'Rejected',
      reviewed_by = auth.uid(),
      reviewed_by_name = v_admin_name,
      reviewed_at = now(),
      rejection_reason = v_reason
  where id = p_loan_id;

  insert into public.notifications (
    recipient_id, type, title, message, link, project_id, loan_id, actor_name
  ) values (
    v_loan.user_id,
    'loan_rejected',
    'Equipment Rejected: ' || coalesce(v_equip_name, 'Item'),
    format('%s rejected %s for "%s". Reason: %s', coalesce(v_admin_name, 'Admin'), coalesce(v_equip_name, 'Item'), coalesce(nullif(v_loan.project_title, ''), 'your project'), v_reason),
    '/pemakaian',
    v_loan.project_id,
    v_loan.id,
    v_admin_name
  );

  return json_build_object('success', true);
end;
$$;

-- 10. Updated RPC: Reject all items in project -> 1 consolidated notification to User
create or replace function public.reject_project_all(p_project_id uuid, p_reason text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_admin_name text;
  v_project public.projects%rowtype;
  v_reason text;
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can reject project requests.';
  end if;

  select full_name into v_admin_name from public.profiles where id = auth.uid();
  select * into v_project from public.projects where id = p_project_id;
  v_reason := coalesce(nullif(trim(p_reason), ''), 'Project request rejected by admin.');

  update public.loans
  set status = 'Rejected',
      reviewed_by = auth.uid(),
      reviewed_by_name = v_admin_name,
      reviewed_at = now(),
      rejection_reason = v_reason
  where project_id = p_project_id and status = 'Pending Approval';

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'No pending items left in this project.';
  end if;

  if v_project.id is not null then
    insert into public.notifications (
      recipient_id, type, title, message, link, project_id, loan_id, actor_name
    ) values (
      v_project.user_id,
      'loan_rejected',
      'Project Rejected: ' || v_project.title,
      format('%s rejected %s item(s) in "%s". Reason: %s', coalesce(v_admin_name, 'Admin'), v_count, v_project.title, v_reason),
      '/pemakaian',
      v_project.id,
      null,
      v_admin_name
    );
  end if;

  return json_build_object('success', true, 'rejected_count', v_count);
end;
$$;

-- 11. Updated RPC: User requests single return -> notifies Admins
create or replace function public.request_return(p_loan_id uuid, p_notes text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
  v_equip_name text;
begin
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then
    raise exception 'Checkout record not found.';
  end if;
  if v_loan.user_id <> auth.uid() and not public.is_admin() then
    raise exception 'You can only return equipment from your own requests.';
  end if;
  if v_loan.status <> 'Approved' then
    raise exception 'Only approved active items can be returned.';
  end if;

  select name into v_equip_name from public.equipment where id = v_loan.equipment_id;

  update public.loans
  set status = 'Return Requested',
      return_requested_at = now(),
      return_request_notes = nullif(trim(p_notes), '')
  where id = p_loan_id;

  perform public.notify_all_admins(
    'return_requested',
    'Return Inspection Needed: ' || coalesce(v_equip_name, 'Equipment'),
    format('%s submitted return of %s (%s). Please inspect completeness & condition.', v_loan.used_by_name, coalesce(v_equip_name, 'Equipment'), coalesce(nullif(v_loan.project_title, ''), 'Project')),
    '/admin?tab=returns',
    v_loan.project_id,
    v_loan.id,
    v_loan.used_by_name
  );

  return json_build_object('success', true);
end;
$$;

-- 12. Updated RPC: User requests project Return All -> 1 consolidated notification to Admins
create or replace function public.request_project_return(p_project_id uuid, p_notes text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_project public.projects%rowtype;
  v_count integer := 0;
begin
  select * into v_project from public.projects where id = p_project_id;

  update public.loans
  set status = 'Return Requested',
      return_requested_at = now(),
      return_request_notes = nullif(trim(p_notes), '')
  where project_id = p_project_id
    and status = 'Approved'
    and (user_id = auth.uid() or public.is_admin());

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'No active approved items found to return in this project.';
  end if;

  if v_project.id is not null then
    perform public.notify_all_admins(
      'return_requested',
      'Return Inspection Needed: ' || v_project.title,
      format('%s submitted return for %s item(s) in "%s". Please inspect condition.', v_project.used_by_name, v_count, v_project.title),
      '/admin?tab=returns',
      v_project.id,
      null,
      v_project.used_by_name
    );
  end if;

  return json_build_object('success', true, 'count', v_count);
end;
$$;

-- 13. Updated RPC: Admin approves return -> notifies User
create or replace function public.confirm_return(
  p_loan_id uuid,
  p_condition public.equipment_condition,
  p_return_notes text default null,
  p_mark_maintenance boolean default false
)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
  v_equip_name text;
  v_admin_name text;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can confirm equipment returns.';
  end if;

  select full_name into v_admin_name from public.profiles where id = auth.uid();
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found or v_loan.status not in ('Approved', 'Return Requested') then
    raise exception 'Active checkout or return request record not found.';
  end if;

  select name into v_equip_name from public.equipment where id = v_loan.equipment_id;

  update public.loans
  set status = 'Returned',
      returned_at = now(),
      return_condition = p_condition,
      return_notes = coalesce(nullif(trim(p_return_notes), ''), 'Returned and inspected by admin.')
  where id = p_loan_id;

  if p_mark_maintenance then
    update public.equipment
    set status = 'Maintenance',
        condition = p_condition,
        current_user_id = null,
        current_user_name = null
    where id = v_loan.equipment_id;
  else
    update public.equipment
    set condition = p_condition
    where id = v_loan.equipment_id;
    perform public.sync_equipment_live_status(v_loan.equipment_id);
  end if;

  insert into public.notifications (
    recipient_id, type, title, message, link, project_id, loan_id, actor_name
  ) values (
    v_loan.user_id,
    'return_approved',
    'Return Verified: ' || coalesce(v_equip_name, 'Equipment'),
    format('%s inspected & approved return of %s (Condition: %s).', coalesce(v_admin_name, 'Admin'), coalesce(v_equip_name, 'Equipment'), p_condition),
    '/pemakaian',
    v_loan.project_id,
    v_loan.id,
    v_admin_name
  );

  return json_build_object('success', true);
end;
$$;

-- 14. Updated RPC: User changes project dates -> notifies Admins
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

  v_reschedule_note := format(
    '[Date Changed: %s – %s -> %s – %s%s]',
    v_project.start_date,
    v_project.end_date,
    p_start_date,
    p_end_date,
    case when nullif(trim(p_reason), '') is not null then ' · ' || trim(p_reason) else '' end
  );
  v_next_desc := trim(v_project.description) || E'\n' || v_reschedule_note;

  update public.projects
  set start_date = p_start_date,
      end_date = p_end_date,
      description = v_next_desc
  where id = p_project_id;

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

  perform public.notify_all_admins(
    'date_changed',
    'Schedule Change: ' || v_project.title,
    format('%s rescheduled "%s" to %s – %s (%s item(s)). Needs re-approval.', v_project.used_by_name, v_project.title, p_start_date, p_end_date, v_kept + v_added),
    '/admin',
    v_project.id,
    null,
    v_project.requested_by_name
  );

  return json_build_object(
    'success', true,
    'kept_count', v_kept,
    'added_count', v_added,
    'removed_count', v_removed
  );
end;
$$;
