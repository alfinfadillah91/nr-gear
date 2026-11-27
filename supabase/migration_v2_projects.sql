-- ============================================================================
-- NR Gear Migration v2: Project-Based Booking, Partial Approvals & Early Return
-- SAFE FOR EXISTING LIVE DATABASE (keeps all 238 equipment & 15 users intact!)
-- Run this once in Supabase Dashboard > SQL Editor > Create a new snippet > Run
-- ============================================================================

-- 1. Add 'Return Requested' status to loan_status enum
alter type public.loan_status add value if not exists 'Return Requested';

-- 2. Create Projects table
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  used_by_name text not null,
  requested_by_name text not null,
  requester_department text not null default 'Newsroom',
  start_date date not null,
  end_date date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint valid_project_date_range check (end_date >= start_date)
);

create index if not exists idx_projects_user_id on public.projects(user_id);
create index if not exists idx_projects_dates on public.projects(start_date, end_date);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
before update on public.projects
for each row execute function public.handle_updated_at();

-- 3. Extend loans table with project link and early-return metadata
alter table public.loans
  add column if not exists project_id uuid references public.projects(id) on delete cascade,
  add column if not exists project_title text not null default '',
  add column if not exists return_requested_at timestamptz,
  add column if not exists return_request_notes text;

create index if not exists idx_loans_project_id on public.loans(project_id);
create index if not exists idx_loans_dates on public.loans(start_date, end_date);

-- 4. RLS for projects table
alter table public.projects enable row level security;

drop policy if exists "Projects viewable by authenticated staff" on public.projects;
create policy "Projects viewable by authenticated staff"
  on public.projects for select to authenticated using (true);

drop policy if exists "Staff can create projects for themselves" on public.projects;
create policy "Staff can create projects for themselves"
  on public.projects for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Owners or admins can update projects" on public.projects;
create policy "Owners or admins can update projects"
  on public.projects for update to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- 5. Enable Realtime for projects
do $$ begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null; end $$;

-- 6. Helper: Sync equipment status based on active approved/return-requested loans
create or replace function public.sync_equipment_live_status(p_equipment_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_equip public.equipment%rowtype;
  v_active public.loans%rowtype;
begin
  select * into v_equip from public.equipment where id = p_equipment_id for update;
  if not found or v_equip.status = 'Maintenance' then
    return;
  end if;

  -- Prefer any active loan overlapping today; otherwise if an approved loan is already active
  select * into v_active
  from public.loans
  where equipment_id = p_equipment_id
    and status in ('Approved', 'Return Requested')
    and start_date <= current_date
  order by start_date asc
  limit 1;

  if found then
    update public.equipment
    set status = 'In Use',
        current_user_id = v_active.user_id,
        current_user_name = v_active.used_by_name
    where id = p_equipment_id;
  else
    update public.equipment
    set status = 'Available',
        current_user_id = null,
        current_user_name = null
    where id = p_equipment_id;
  end if;
end;
$$;

-- 7. Updated Atomic RPC: Approve single item (date-range aware)
create or replace function public.approve_loan(p_loan_id uuid)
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

  return json_build_object('success', true);
end;
$$;

-- 8. Atomic RPC: Approve all pending items in a project
create or replace function public.approve_project_all(p_project_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan_id uuid;
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can approve project requests.';
  end if;

  for v_loan_id in
    select id from public.loans
    where project_id = p_project_id and status = 'Pending Approval'
    order by created_at asc
  loop
    perform public.approve_loan(v_loan_id);
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then
    raise exception 'No pending items left in this project.';
  end if;

  return json_build_object('success', true, 'approved_count', v_count);
end;
$$;

-- 9. Atomic RPC: Reject all pending items in a project
create or replace function public.reject_project_all(p_project_id uuid, p_reason text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_admin_name text;
  v_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can reject project requests.';
  end if;

  select full_name into v_admin_name from public.profiles where id = auth.uid();

  update public.loans
  set status = 'Rejected',
      reviewed_by = auth.uid(),
      reviewed_by_name = v_admin_name,
      reviewed_at = now(),
      rejection_reason = coalesce(nullif(trim(p_reason), ''), 'Project request rejected by admin.')
  where project_id = p_project_id and status = 'Pending Approval';

  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'No pending items left in this project.';
  end if;

  return json_build_object('success', true, 'rejected_count', v_count);
end;
$$;

-- 10. Atomic RPC: User requests early return for a single item
create or replace function public.request_return(p_loan_id uuid, p_notes text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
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

  update public.loans
  set status = 'Return Requested',
      return_requested_at = now(),
      return_request_notes = nullif(trim(p_notes), '')
  where id = p_loan_id;

  return json_build_object('success', true);
end;
$$;

-- 11. Atomic RPC: User requests early return for all approved items in a project
create or replace function public.request_project_return(p_project_id uuid, p_notes text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_count integer := 0;
begin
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

  return json_build_object('success', true, 'count', v_count);
end;
$$;

-- 12. Updated Atomic RPC: Admin inspects & approves equipment return
create or replace function public.confirm_return(
  p_loan_id uuid,
  p_condition public.equipment_condition,
  p_return_notes text default null,
  p_mark_maintenance boolean default false
)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can confirm equipment returns.';
  end if;

  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found or v_loan.status not in ('Approved', 'Return Requested') then
    raise exception 'Active checkout or return request record not found.';
  end if;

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

  return json_build_object('success', true);
end;
$$;
