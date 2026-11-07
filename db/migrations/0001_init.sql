-- TVK Ward Complaint Portal — 0001_init
-- Run this on a fresh Supabase project (SQL editor) before enabling auth.
-- Idempotent-safe: uses IF NOT EXISTS / OR REPLACE everywhere.

-- ============================================================
-- Extensions
-- ============================================================
create extension if not exists pgcrypto;

-- ============================================================
-- Enums
-- ============================================================
do $$
begin
  create type public.user_role as enum ('public', 'ward_admin', 'super_admin');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.complaint_status as enum
    ('NEW','ASSIGNED','IN_PROGRESS','RESOLVED','CLOSED','REJECTED');
exception when duplicate_object then null;
end $$;

-- ============================================================
-- wards
-- ============================================================
create table if not exists public.wards (
  id uuid primary key default gen_random_uuid(),
  ward_number int not null unique,
  name_ta text not null,
  name_en text not null,
  district text not null default 'Salem',
  incharge_name text,
  incharge_phone text check (incharge_phone is null or incharge_phone ~ '^[6-9][0-9]{9}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============================================================
-- users (mirrors auth.users; role is the enforcement key)
-- ============================================================
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  phone text not null unique default '',
  name text,
  role public.user_role not null default 'public',
  ward_id uuid references public.wards (id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_login timestamptz,
  check (phone = '' or phone ~ '^[0-9]{10}$')
);

-- ============================================================
-- complaints
-- ============================================================
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  ticket_no text not null unique check (ticket_no ~ '^W-[0-9]{4}-[0-9]{6}$'),
  ward_id uuid not null references public.wards (id) on delete restrict,
  category text not null,
  description text not null check (char_length(description) between 3 and 2000),
  citizen_name text not null check (char_length(citizen_name) between 1 and 100),
  citizen_phone text not null check (citizen_phone ~ '^[6-9][0-9]{9}$'),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  address_text text,
  status public.complaint_status not null default 'NEW',
  priority int not null default 0,
  created_at timestamptz not null default now(),
  due_at timestamptz not null default now() + interval '48 hours',
  assigned_to uuid references public.users (id) on delete set null,
  resolved_at timestamptz,
  closed_at timestamptz,
  rejection_reason text,
  updated_at timestamptz not null default now(),
  check (lat is null and lng is null or lat is not null and lng is not null)
);

create index if not exists complaints_ward_status_idx on public.complaints (ward_id, status);
create index if not exists complaints_phone_idx on public.complaints (citizen_phone);
create index if not exists complaints_due_idx on public.complaints (due_at) where status in ('NEW','ASSIGNED','IN_PROGRESS');

-- ============================================================
-- complaint_photos
-- ============================================================
create table if not exists public.complaint_photos (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  url text not null,
  kind text not null default 'issue' check (kind in ('issue','proof')),
  uploaded_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists complaint_photos_complaint_idx on public.complaint_photos (complaint_id);

-- ============================================================
-- complaint_updates (append-only audit trail)
-- ============================================================
create table if not exists public.complaint_updates (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  actor_id uuid references public.users (id) on delete set null,
  action text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists complaint_updates_complaint_idx
  on public.complaint_updates (complaint_id, created_at);

-- ============================================================
-- escalations (unique on (complaint_id, level) => cron is idempotent)
-- ============================================================
create table if not exists public.escalations (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints (id) on delete cascade,
  level int not null check (level between 1 and 3),
  fired_at timestamptz not null default now(),
  notified_user_id uuid references public.users (id) on delete set null,
  unique (complaint_id, level)
);

-- ============================================================
-- notifications
-- ============================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users (id) on delete cascade,
  channel text not null default 'sms' check (channel in ('inapp','sms','whatsapp')),
  payload jsonb not null default '{}'::jsonb,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  error text
);

create index if not exists notifications_user_idx on public.notifications (user_id, read_at);

-- ============================================================
-- complaint categories (configurable via the table)
-- ============================================================
create table if not exists public.complaint_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name_ta text not null,
  name_en text not null,
  sort_order int not null default 0,
  active boolean not null default true
);

-- ============================================================
-- updated_at trigger
-- ============================================================
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists complaints_set_updated_at on public.complaints;
create trigger complaints_set_updated_at
  before update on public.complaints
  for each row execute function public.set_updated_at();

-- ============================================================
-- auth.users -> public.users mirror
-- ============================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, phone, role)
  values (new.id, coalesce(regexp_replace(new.phone, '^\+91', ''), ''), 'public')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================
-- Access helpers (used by RLS policies)
-- ============================================================
create or replace function public.current_user_role()
returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'super_admin' and active
  );
$$;

create or replace function public.is_ward_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role = 'ward_admin' and active
  );
$$;

create or replace function public.admin_ward_id()
returns uuid
language sql stable security definer set search_path = public as $$
  select ward_id from public.users
  where id = auth.uid() and role = 'ward_admin' and active;
$$;

-- Ward admins may only ever see this ward's rows, even with crafted queries.
create or replace function public.ward_admin_of(p_ward_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select p_ward_id = public.admin_ward_id();
$$;

-- ============================================================
-- Citizen tracking (SECURITY DEFINER: exposes safe columns only)
-- ============================================================
create or replace function public.track_complaint_search(
  p_ticket text,
  p_phone text
)
returns table (
  ticket_no text,
  category text,
  status public.complaint_status,
  description text,
  created_at timestamptz,
  due_at timestamptz,
  ward_number int,
  ward_name_ta text,
  updates jsonb,
  proof_photos text[]
)
language plpgsql security definer set search_path = public as $$
declare
  v_row public.complaints%rowtype;
begin
  if p_ticket is not null then
    select * into v_row
    from public.complaints c
    where c.ticket_no = p_ticket
    limit 1;
  elsif p_phone is not null then
    select * into v_row
    from public.complaints c
    where c.citizen_phone = regexp_replace(p_phone, '^\+91', '')
    order by c.created_at desc
    limit 1;
  else
    return;
  end if;

  if not found then
    return;
  end if;

  return query
  select
    v_row.ticket_no,
    v_row.category::text,
    v_row.status,
    v_row.description,
    v_row.created_at,
    v_row.due_at,
    w.ward_number,
    w.name_ta,
    coalesce((
      select jsonb_agg(
        jsonb_build_object('action', u.action, 'note', u.note, 'created_at', u.created_at)
        order by u.created_at
      )
      from public.complaint_updates u
      where u.complaint_id = v_row.id
    ), '[]'::jsonb),
    coalesce((
      select array_agg(p.url order by p.created_at)
      from public.complaint_photos p
      where p.complaint_id = v_row.id and p.kind = 'proof'
    ), '{}'::text[])
  from public.wards w
  where w.id = v_row.ward_id;
end $$;

-- Count complaints filed by a phone in the last 24h (rate limit).
create or replace function public.count_recent_complaints(p_phone text)
returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int
  from public.complaints
  where citizen_phone = regexp_replace(p_phone, '^\+91', '')
    and created_at >= now() - interval '24 hours';
$$;

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.wards enable row level security;
alter table public.users enable row level security;
alter table public.complaints enable row level security;
alter table public.complaint_photos enable row level security;
alter table public.complaint_updates enable row level security;
alter table public.escalations enable row level security;
alter table public.notifications enable row level security;
alter table public.complaint_categories enable row level security;

-- wards: public directory; everyone may read, nobody writes via API
drop policy if exists wards_select_public on public.wards;
create policy wards_select_public
  on public.wards for select to anon, authenticated
  using (true);

-- complaint_categories: public read for the form dropdown
drop policy if exists categories_select_public on public.complaint_categories;
create policy categories_select_public
  on public.complaint_categories for select to anon, authenticated
  using (true);

-- complaints: public may file (server validates phone/rate limits; tracked via
-- SECURITY DEFINER search function, so no public SELECT over citizen data)
drop policy if exists complaints_insert_public on public.complaints;
create policy complaints_insert_public
  on public.complaints for insert to anon, authenticated
  with check (true);

drop policy if exists complaints_select_staff on public.complaints;
create policy complaints_select_staff
  on public.complaints for select to authenticated
  using (
    public.is_super_admin()
    or (public.is_ward_admin() and ward_id = public.admin_ward_id())
  );

drop policy if exists complaints_update_staff on public.complaints;
create policy complaints_update_staff
  on public.complaints for update to authenticated
  using (
    public.is_super_admin()
    or (public.is_ward_admin() and ward_id = public.admin_ward_id())
  )
  with check (true);

-- complaint_photos: citizens add issue photos; staff read/update scoped
drop policy if exists photos_insert_public on public.complaint_photos;
create policy photos_insert_public
  on public.complaint_photos for insert to anon, authenticated
  with check (true);

drop policy if exists photos_read_staff on public.complaint_photos;
create policy photos_read_staff
  on public.complaint_photos for select to authenticated
  using (
    public.is_super_admin()
    or (
      public.is_ward_admin()
      and exists (
        select 1 from public.complaints c
        where c.id = complaint_id and c.ward_id = public.admin_ward_id()
      )
    )
  );

drop policy if exists photos_update_staff on public.complaint_photos;
create policy photos_update_staff
  on public.complaint_photos for update to authenticated
  using (
    public.is_super_admin()
    or (
      public.is_ward_admin()
      and exists (
        select 1 from public.complaints c
        where c.id = complaint_id and c.ward_id = public.admin_ward_id()
      )
    )
  )
  with check (true);

-- complaint_updates: append-only audit trail
drop policy if exists updates_insert on public.complaint_updates;
create policy updates_insert
  on public.complaint_updates for insert to anon, authenticated
  with check (true);

drop policy if exists updates_read_staff on public.complaint_updates;
create policy updates_read_staff
  on public.complaint_updates for select to authenticated
  using (
    public.is_super_admin()
    or (
      public.is_ward_admin()
      and exists (
        select 1 from public.complaints c
        where c.id = complaint_id and c.ward_id = public.admin_ward_id()
      )
    )
  );

-- users: self read; management via super_admin only
drop policy if exists users_select on public.users;
create policy users_select
  on public.users for select to authenticated
  using (id = auth.uid() or public.is_super_admin());

drop policy if exists users_insert_staff on public.users;
create policy users_insert_staff
  on public.users for insert to authenticated
  with check (public.is_super_admin());

drop policy if exists users_update_staff on public.users;
create policy users_update_staff
  on public.users for update to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- escalations: staff only
drop policy if exists escalations_staff on public.escalations;
create policy escalations_staff
  on public.escalations for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- notifications: staff only
drop policy if exists notifications_staff on public.notifications;
create policy notifications_staff
  on public.notifications for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ============================================================
-- Seed data
-- ============================================================
insert into public.wards (ward_number, name_ta, name_en, district)
values (1, 'அரிசிபாளையம்', 'Arisipalayam', 'Salem')
on conflict (ward_number) do nothing;

insert into public.complaint_categories (code, name_ta, name_en, sort_order) values
  ('garbage',      'குப்பை',       'Garbage',       1),
  ('water',        'குடிநீர்',      'Water supply',  2),
  ('street_light', 'தெரு விளக்கு', 'Street light',  3),
  ('road',         'சாலை',         'Roads',         4),
  ('drainage',     'கழிவுநீர்',    'Drainage',      5),
  ('electricity',  'மின்சாரம்',    'Electricity',   6),
  ('other',        'மற்றவை',       'Other',         99)
on conflict (code) do nothing;

-- ============================================================
-- Granular roles via custom claims (Supabase user management)
--   Call this to promote an existing SuperAdmin auth user to super_admin:
--   select public.set_claim('user-uuid', 'app_role', 'super_admin'::jsonb);
--   (or manage `role` directly in public.users — the RLS reads public.users.)
-- ============================================================