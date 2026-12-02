-- TVK Ward Complaint Portal — 0010_ward_admin_notifications
-- Additive migration:
-- 1. Updates public.file_complaint so every active ward_admin for p_ward_id
--    receives an in-app notification containing ward_id and category metadata.
-- 2. Publishes public.notifications to supabase_realtime if not already added.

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
  v_url text;
begin
  if not exists (select 1 from public.wards w where w.id = p_ward_id and w.active) then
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
  from public.complaints c
  where c.citizen_phone = v_phone and c.created_at >= now() - interval '24 hours';

  if v_count >= 3 then
    raise exception 'rate limited';
  end if;

  v_ticket := public.generate_complaint_ticket();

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

  insert into public.notifications (user_id, channel, payload)
  select
    u.id,
    'inapp',
    jsonb_build_object(
      'type', 'new_complaint',
      'complaint_id', v_id,
      'ticket_no', v_ticket,
      'ward_id', p_ward_id,
      'category', p_category
    )
  from public.users u
  where u.role::text = 'ward_admin'
    and u.ward_id = p_ward_id
    and u.active;

  return query select v_id, v_ticket, v_due;
end $$;

revoke all on function public.file_complaint(
  uuid, text, text, text, text, double precision, double precision, text, text[]
) from public;
grant execute on function public.file_complaint(
  uuid, text, text, text, text, double precision, double precision, text, text[]
) to anon, authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;

alter table public.notifications replica identity full;
