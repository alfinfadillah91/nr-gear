-- ============================================================================
-- NR Gear: Database Schema for Office Camera Equipment Inventory & Checkout
-- Run this script in Supabase SQL Editor (Dashboard > SQL Editor > New Query)
-- ============================================================================

-- 1. Custom ENUM Types
do $$ begin
  create type public.user_role as enum ('user', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.equipment_category as enum ('Camera', 'Lens', 'Lighting', 'Audio', 'Accessories', 'Computers');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.equipment_condition as enum ('Good', 'Needs Repair', 'Need Replacement');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.equipment_status as enum ('Available', 'In Use', 'Maintenance');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.loan_status as enum ('Pending Approval', 'Approved', 'Return Requested', 'Rejected', 'Returned');
exception when duplicate_object then null; end $$;

alter type public.loan_status add value if not exists 'Return Requested';

-- 2. Profiles Table (Linked to Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  department text not null default 'Production',
  role public.user_role not null default 'user',
  avatar_initials text generated always as (
    upper(left(full_name, 1) || coalesce(substring(full_name from ' (.)'), substring(full_name from 2 for 1)))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Equipment Table (Master Camera & Studio Assets)
create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  asset_number text,
  serial_number text,
  category public.equipment_category not null,
  condition public.equipment_condition not null default 'Good',
  status public.equipment_status not null default 'Available',
  current_user_id uuid references public.profiles(id) on delete set null,
  current_user_name text,
  image_url text,
  storage_location text not null default '',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Partial unique indexes allow blank/null Asset Number & Serial Number while preventing duplicates once filled
create unique index if not exists idx_equipment_asset_number_unique
  on public.equipment(upper(asset_number))
  where asset_number is not null and btrim(asset_number) <> '';

create unique index if not exists idx_equipment_serial_number_unique
  on public.equipment(upper(serial_number))
  where serial_number is not null and btrim(serial_number) <> '';

-- 4. Projects Table (Project-first multi-equipment requests)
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

-- 5. Loans Table (Requests, Active Usage, Early Returns, and Audit History Log)
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  project_title text not null default '',
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  used_by_name text not null,
  requested_by_name text not null,
  requester_department text not null default 'Production',
  start_date date not null,
  end_date date not null,
  project_notes text not null,
  status public.loan_status not null default 'Pending Approval',
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_by_name text,
  reviewed_at timestamptz,
  rejection_reason text,
  return_requested_at timestamptz,
  return_request_notes text,
  returned_at timestamptz,
  return_condition public.equipment_condition,
  return_notes text,
  created_at timestamptz not null default now(),
  constraint valid_date_range check (end_date >= start_date)
);

-- Indexes for fast search and filtering
create index if not exists idx_equipment_category on public.equipment(category);
create index if not exists idx_equipment_status on public.equipment(status);
create index if not exists idx_projects_user_id on public.projects(user_id);
create index if not exists idx_projects_dates on public.projects(start_date, end_date);
create index if not exists idx_loans_project_id on public.loans(project_id);
create index if not exists idx_loans_dates on public.loans(start_date, end_date);
create index if not exists idx_loans_equipment_id on public.loans(equipment_id);
create index if not exists idx_loans_user_id on public.loans(user_id);
create index if not exists idx_loans_status on public.loans(status);

-- 6. Helper Functions & Triggers
create or replace function public.handle_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.handle_updated_at();

drop trigger if exists trg_equipment_updated_at on public.equipment;
create trigger trg_equipment_updated_at
before update on public.equipment
for each row execute function public.handle_updated_at();

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
before update on public.projects
for each row execute function public.handle_updated_at();

-- Auto-create profile when a new employee signs up via Supabase Auth (restricted to @rgei.com)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(new.email, '')) not like '%@rgei.com' then
    raise exception 'Only @rgei.com work email addresses are allowed.';
  end if;

  insert into public.profiles (id, email, full_name, department, role)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    coalesce(nullif(trim(new.raw_user_meta_data->>'department'), ''), 'Newsroom'),
    'user'::public.user_role
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Helper: check if current authenticated user is Admin
create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Helper: Sync equipment status based on active approved/return-requested loans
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

-- 7. Atomic RPC Functions for Admin Approval, Partial Project Approval & Early Return Verification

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

create or replace function public.reject_loan(p_loan_id uuid, p_reason text default null)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_admin_name text;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can reject equipment requests.';
  end if;

  select full_name into v_admin_name from public.profiles where id = auth.uid();

  update public.loans
  set status = 'Rejected',
      reviewed_by = auth.uid(),
      reviewed_by_name = v_admin_name,
      reviewed_at = now(),
      rejection_reason = p_reason
  where id = p_loan_id and status = 'Pending Approval';

  if not found then
    raise exception 'Request not found or already processed.';
  end if;

  return json_build_object('success', true);
end;
$$;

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

  return json_build_object(
    'success', true,
    'kept_count', v_kept,
    'added_count', v_added,
    'removed_count', v_removed
  );
end;
$$;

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

-- 8. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.equipment enable row level security;
alter table public.projects enable row level security;
alter table public.loans enable row level security;

drop policy if exists "Profiles viewable by authenticated staff" on public.profiles;
create policy "Profiles viewable by authenticated staff"
  on public.profiles for select to authenticated using (true);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
  );

drop policy if exists "Equipment viewable by authenticated staff" on public.equipment;
create policy "Equipment viewable by authenticated staff"
  on public.equipment for select to authenticated using (true);

drop policy if exists "Admins can insert equipment" on public.equipment;
create policy "Admins can insert equipment"
  on public.equipment for insert to authenticated with check (public.is_admin());

drop policy if exists "Admins can update equipment" on public.equipment;
create policy "Admins can update equipment"
  on public.equipment for update to authenticated using (public.is_admin());

drop policy if exists "Admins can delete equipment" on public.equipment;
create policy "Admins can delete equipment"
  on public.equipment for delete to authenticated using (public.is_admin());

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

drop policy if exists "Loans viewable by authenticated staff" on public.loans;
create policy "Loans viewable by authenticated staff"
  on public.loans for select to authenticated using (true);

drop policy if exists "Staff can create loan requests for themselves" on public.loans;
create policy "Staff can create loan requests for themselves"
  on public.loans for insert to authenticated
  with check (auth.uid() = user_id and status = 'Pending Approval');

drop policy if exists "Admins can update loans" on public.loans;
create policy "Admins can update loans"
  on public.loans for update to authenticated using (public.is_admin());

-- 9. Enable Realtime for instant status badge updates across devices
do $$ begin
  alter publication supabase_realtime add table public.equipment;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null; end $$;

do $$ begin
  alter publication supabase_realtime add table public.loans;
exception when duplicate_object then null; end $$;

-- 9. Supabase Storage Bucket for Equipment Photos (Admin Upload / Public Read)
insert into storage.buckets (id, name, public)
values ('equipment-images', 'equipment-images', true)
on conflict (id) do nothing;

drop policy if exists "Equipment images are publicly readable" on storage.objects;
create policy "Equipment images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'equipment-images');

drop policy if exists "Admins can upload equipment images" on storage.objects;
create policy "Admins can upload equipment images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'equipment-images' and public.is_admin());

drop policy if exists "Admins can update equipment images" on storage.objects;
create policy "Admins can update equipment images"
  on storage.objects for update to authenticated
  using (bucket_id = 'equipment-images' and public.is_admin());

drop policy if exists "Admins can delete equipment images" on storage.objects;
create policy "Admins can delete equipment images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'equipment-images' and public.is_admin());

-- 10. Real-Time In-App Notifications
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

do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;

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
    recipient_id, type, title, message, link, project_id, loan_id, actor_name
  )
  select p.id, p_type, p_title, p_message, p_link, p_project_id, p_loan_id, p_actor_name
  from public.profiles p
  where p.role = 'admin';
end;
$$;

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

