-- TVK Ward Complaint Portal — 0003_zones_roles
-- Run AFTER 0001_init.sql and 0002_admin.sql.
-- Adds zones, zonal admins, second ward secretary, archive/spam flags,
-- tightens public inserts behind a SECURITY DEFINER RPC, and fixes RLS gaps.

-- ============================================================
-- Roles
-- ============================================================
alter type public.user_role add value if not exists 'zonal_admin';

-- ============================================================
-- Zones
-- ============================================================
create table if not exists public.zones (
  id uuid primary key default gen_random_uuid(),
  name_ta text not null,
  name_en text not null,
  incharge_name text,
  incharge_phone text check (incharge_phone is null or incharge_phone ~ '^[6-9][0-9]{9}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.zone_wards (
  zone_id uuid not null references public.zones (id) on delete cascade,
  ward_id uuid not null references public.wards (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (zone_id, ward_id),
  unique (ward_id)
);

create index if not exists zone_wards_zone_idx on public.zone_wards (zone_id);

-- ============================================================
-- Wards: zone + second secretary
-- ============================================================
alter table public.wards
  add column if not exists zone_id uuid references public.zones (id) on delete set null,
  add column if not exists secretary2_name text,
  add column if not exists secretary2_phone text check (
    secretary2_phone is null or secretary2_phone ~ '^[6-9][0-9]{9}$'
  );

alter table public.wards
  alter column district set default 'Erode West';

create index if not exists wards_zone_idx on public.wards (zone_id);

-- Keep wards.zone_id in sync with zone_wards (single source of truth).
create or replace function public.sync_ward_zone()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    update public.wards set zone_id = null where id = old.ward_id;
    return old;
  end if;

  update public.wards set zone_id = new.zone_id where id = new.ward_id;

  if (select count(*) from public.zone_wards where zone_id = new.zone_id) > 2 then
    raise exception 'A zone can contain at most 2 wards';
  end if;

  return new;
end $$;

drop trigger if exists zone_wards_sync on public.zone_wards;
create trigger zone_wards_sync
  after insert or update or delete on public.zone_wards
  for each row execute function public.sync_ward_zone();

-- ============================================================
-- Users: email-based staff auth + zone scope
-- ============================================================
alter table public.users
  add column if not exists email text,
  add column if not exists zone_id uuid references public.zones (id) on delete set null;

alter table public.users alter column phone drop not null;
alter table public.users alter column phone drop default;
alter table public.users drop constraint if exists users_phone_key;

create unique index if not exists users_phone_unique_idx
  on public.users (phone)
  where phone is not null and phone <> '';

create unique index if not exists users_email_unique_idx
  on public.users (lower(email))
  where email is not null and email <> '';

create index if not exists users_zone_idx on public.users (zone_id);

update public.users pu
set email = au.email
from auth.users au
where au.id = pu.id and pu.email is null;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, phone, email, role)
  values (
    new.id,
    nullif(regexp_replace(coalesce(new.phone, ''), '^\+91', ''), ''),
    new.email,
    'public'
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;

-- ============================================================
-- Complaints: archive / duplicate / spam
-- ============================================================
alter table public.complaints
  add column if not exists archived_at timestamptz,
  add column if not exists is_duplicate_of uuid references public.complaints (id) on delete set null,
  add column if not exists is_spam boolean not null default false;

create index if not exists complaints_archived_idx
  on public.complaints (archived_at) where archived_at is null;

-- Stamp assigned_to when a ward admin moves a complaint to ASSIGNED.
create or replace function public.stamp_assigned_to()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'ASSIGNED' and new.assigned_to is null and auth.uid() is not null then
    new.assigned_to := auth.uid();
  end if;
  return new;
end $$;

drop trigger if exists complaints_stamp_assigned on public.complaints;
create trigger complaints_stamp_assigned
  before update of status on public.complaints
  for each row execute function public.stamp_assigned_to();

-- ============================================================
-- Access helpers
-- ============================================================
create or replace function public.is_zonal_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role::text = 'zonal_admin' and active
  );
$$;

create or replace function public.current_zone_id()
returns uuid
language sql stable security definer set search_path = public as $$
  select zone_id from public.users
  where id = auth.uid() and role::text = 'zonal_admin' and active;
$$;

create or replace function public.zonal_admin_of(p_ward_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.wards w
    join public.users u on u.zone_id = w.zone_id
    where w.id = p_ward_id
      and u.id = auth.uid()
      and u.role::text = 'zonal_admin'
      and u.active
  );
$$;

-- ============================================================
-- RLS: zones (public read, super admin write)
-- ============================================================
alter table public.zones enable row level security;
alter table public.zone_wards enable row level security;

drop policy if exists zones_read on public.zones;
create policy zones_read
  on public.zones for select to anon, authenticated
  using (true);

drop policy if exists zones_write on public.zones;
create policy zones_write
  on public.zones for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

drop policy if exists zone_wards_read on public.zone_wards;
create policy zone_wards_read
  on public.zone_wards for select to anon, authenticated
  using (true);

drop policy if exists zone_wards_write on public.zone_wards;
create policy zone_wards_write
  on public.zone_wards for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ============================================================
-- RLS: wards (fix missing super admin writes)
-- ============================================================
drop policy if exists wards_write on public.wards;
create policy wards_write
  on public.wards for all to authenticated
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- ============================================================
-- RLS: staff reads, add zonal scope (read-only)
-- ============================================================
drop policy if exists complaints_select_staff on public.complaints;
create policy complaints_select_staff
  on public.complaints for select to authenticated
  using (
    public.is_super_admin()
    or (public.is_ward_admin() and ward_id = public.admin_ward_id())
    or (public.is_zonal_admin() and public.zonal_admin_of(ward_id))
  );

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
    or (
      public.is_zonal_admin()
      and exists (
        select 1 from public.complaints c
        where c.id = complaint_id and public.zonal_admin_of(c.ward_id)
      )
    )
  );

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
    or (
      public.is_zonal_admin()
      and exists (
        select 1 from public.complaints c
        where c.id = complaint_id and public.zonal_admin_of(c.ward_id)
      )
    )
  );

drop policy if exists escalations_zonal_read on public.escalations;
create policy escalations_zonal_read
  on public.escalations for select to authenticated
  using (
    public.is_super_admin()
    or (
      public.is_zonal_admin()
      and exists (
        select 1 from public.complaints c
        where c.id = complaint_id and public.zonal_admin_of(c.ward_id)
      )
    )
  );

-- ============================================================
-- Public writes: close direct table inserts; use file_complaint()
-- ============================================================
drop policy if exists complaints_insert_public on public.complaints;
drop policy if exists photos_insert_public on public.complaint_photos;
drop policy if exists updates_insert on public.complaint_updates;

create sequence if not exists public.complaint_ticket_seq start with 1001;

create or replace function public.file_complaint(
  p_ward_id uuid,
  p_category text,
  p_description text,
  p_citizen_name text,
  p_citizen_phone text,
  p_lat double precision,
  p_lng double precision,
  p_address_text text,
  p_photo_urls text[]
)
returns table (id uuid, ticket_no text, due_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_phone text := regexp_replace(coalesce(p_citizen_phone, ''), '^\+91', '');
  v_ticket text;
  v_id uuid;
  v_due timestamptz := now() + interval '48 hours';
  v_count int;
  v_ward_admin uuid;
  v_url text;
begin
  if not exists (select 1 from public.wards where id = p_ward_id and active) then
    raise exception 'invalid ward';
  end if;

  if p_category not in ('garbage','water','street_light','road','drainage','electricity','other') then
    raise exception 'invalid category';
  end if;

  if char_length(trim(p_description)) < 15 or char_length(trim(p_description)) > 2000 then
    raise exception 'invalid description';
  end if;

  if v_phone !~ '^[6-9][0-9]{9}$' then
    raise exception 'invalid phone';
  end if;

  if p_lat is not null and p_lng is null or p_lat is null and p_lng is not null then
    raise exception 'invalid location';
  end if;

  select count(*) into v_count
  from public.complaints
  where citizen_phone = v_phone and created_at >= now() - interval '24 hours';

  if v_count >= 3 then
    raise exception 'rate limited';
  end if;

  v_ticket := 'W-' || to_char(now(), 'YYYY') || '-' ||
    lpad(nextval('public.complaint_ticket_seq')::text, 6, '0');

  insert into public.complaints (
    ticket_no, ward_id, category, description, citizen_name, citizen_phone,
    lat, lng, address_text, due_at
  )
  values (
    v_ticket, p_ward_id, p_category, trim(p_description), trim(p_citizen_name),
    v_phone, p_lat, p_lng, nullif(trim(coalesce(p_address_text, '')), ''), v_due
  )
  returning public.complaints.id into v_id;

  foreach v_url in array coalesce(p_photo_urls, '{}'::text[]) loop
    insert into public.complaint_photos (complaint_id, url, kind)
    values (v_id, v_url, 'issue');
  end loop;

  insert into public.complaint_updates (complaint_id, actor_id, action)
  values (v_id, null, 'filed');

  select id into v_ward_admin
  from public.users
  where role::text = 'ward_admin' and ward_id = p_ward_id and active
  limit 1;

  if v_ward_admin is not null then
    insert into public.notifications (user_id, channel, payload)
    values (
      v_ward_admin,
      'inapp',
      jsonb_build_object('type', 'new_complaint', 'complaint_id', v_id, 'ticket_no', v_ticket)
    );
  end if;

  return query select v_id, v_ticket, v_due;
end $$;

revoke all on function public.file_complaint(
  uuid, text, text, text, text, double precision, double precision, text, text[]
) from public;
grant execute on function public.file_complaint(
  uuid, text, text, text, text, double precision, double precision, text, text[]
) to anon, authenticated;

-- ============================================================
-- Tracking: include assigned staff name
-- ============================================================
drop function if exists public.track_complaint_search(text, text);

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
  staff_name text,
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

  if v_row.id is null then
    return;
  end if;

  return query
  select
    v_row.ticket_no,
    v_row.category,
    v_row.status,
    v_row.description,
    v_row.created_at,
    v_row.due_at,
    w.ward_number,
    w.name_ta,
    u.name,
    coalesce((
      select jsonb_agg(
        jsonb_build_object('action', cu.action, 'note', cu.note, 'created_at', cu.created_at)
        order by cu.created_at
      )
      from public.complaint_updates cu
      where cu.complaint_id = v_row.id
    ), '[]'::jsonb),
    coalesce((
      select array_agg(p.url order by p.created_at)
      from public.complaint_photos p
      where p.complaint_id = v_row.id and p.kind = 'proof'
    ), '{}'::text[])
  from public.wards w
  left join public.users u on u.id = v_row.assigned_to
  where w.id = v_row.ward_id;
end $$;

grant execute on function public.track_complaint_search(text, text) to anon, authenticated;

-- ============================================================
-- Archive old closed complaints (12 months)
-- ============================================================
create or replace function public.archive_old_complaints()
returns void
language sql security definer set search_path = public as $$
  update public.complaints
  set archived_at = now()
  where status in ('CLOSED', 'REJECTED')
    and archived_at is null
    and coalesce(closed_at, resolved_at, created_at) < now() - interval '12 months';
$$;

-- ============================================================
-- Admin email listing includes zonal admins
-- ============================================================
create or replace function public.list_admin_emails()
returns table (id uuid, email text)
language sql stable security definer set search_path = public as $$
  select au.id, au.email
  from auth.users au
  join public.users pu on pu.id = au.id
  where pu.role::text in ('ward_admin', 'zonal_admin', 'super_admin')
    and public.is_super_admin();
$$;

-- ============================================================
-- Storage policies for complaint photos
-- ============================================================
drop policy if exists "complaint_photos_insert" on storage.objects;
create policy "complaint_photos_insert"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'complaint-photos');

drop policy if exists "complaint_photos_read" on storage.objects;
create policy "complaint_photos_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'complaint-photos');

-- ============================================================
-- Cron (run separately after enabling pg_cron)
-- ============================================================
-- select cron.schedule('escalation-check', '*/15 * * * *', $$ select public.run_escalation_check(); $$);
-- select cron.schedule('auto-close-resolved', '0 * * * *', $$ select public.auto_close_resolved(); $$);
-- select cron.schedule('refresh-priority', '*/10 * * * *', $$ select public.refresh_complaint_priority(); $$);
-- select cron.schedule('archive-old-complaints', '0 2 * * *', $$ select public.archive_old_complaints(); $$);
