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
  create type public.loan_status as enum ('Pending Approval', 'Approved', 'Rejected', 'Returned');
exception when duplicate_object then null; end $$;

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

-- 4. Loans Table (Requests, Active Usage, and Audit History Log)
create table if not exists public.loans (
  id uuid primary key default gen_random_uuid(),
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
  returned_at timestamptz,
  return_condition public.equipment_condition,
  return_notes text,
  created_at timestamptz not null default now(),
  constraint valid_date_range check (end_date >= start_date)
);

-- Indexes for fast search and filtering
create index if not exists idx_equipment_category on public.equipment(category);
create index if not exists idx_equipment_status on public.equipment(status);
create index if not exists idx_loans_equipment_id on public.loans(equipment_id);
create index if not exists idx_loans_user_id on public.loans(user_id);
create index if not exists idx_loans_status on public.loans(status);

-- 5. Helper Functions & Triggers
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

-- 6. Atomic RPC Functions for Admin Approval & Return Confirmation

create or replace function public.approve_loan(p_loan_id uuid)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
  v_equip public.equipment%rowtype;
  v_admin_name text;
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
  if v_equip.status <> 'Available' then
    raise exception 'Equipment is currently not available (status: %).', v_equip.status;
  end if;

  update public.loans
  set status = 'Approved',
      reviewed_by = auth.uid(),
      reviewed_by_name = v_admin_name,
      reviewed_at = now()
  where id = p_loan_id;

  update public.equipment
  set status = 'In Use',
      current_user_id = v_loan.user_id,
      current_user_name = v_loan.used_by_name
  where id = v_loan.equipment_id;

  return json_build_object('success', true);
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

create or replace function public.confirm_return(
  p_loan_id uuid,
  p_condition public.equipment_condition,
  p_return_notes text default null,
  p_mark_maintenance boolean default false
)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_loan public.loans%rowtype;
  v_next_status public.equipment_status;
begin
  if not public.is_admin() then
    raise exception 'Only Admins can confirm equipment returns.';
  end if;

  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found or v_loan.status <> 'Approved' then
    raise exception 'Active checkout record not found.';
  end if;

  v_next_status := case when p_mark_maintenance then 'Maintenance'::public.equipment_status else 'Available'::public.equipment_status end;

  update public.loans
  set status = 'Returned',
      returned_at = now(),
      return_condition = p_condition,
      return_notes = p_return_notes
  where id = p_loan_id;

  update public.equipment
  set status = v_next_status,
      condition = p_condition,
      current_user_id = null,
      current_user_name = null
  where id = v_loan.equipment_id;

  return json_build_object('success', true);
end;
$$;

-- 7. Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.equipment enable row level security;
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

-- 8. Enable Realtime for instant status badge updates across devices
do $$ begin
  alter publication supabase_realtime add table public.equipment;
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
