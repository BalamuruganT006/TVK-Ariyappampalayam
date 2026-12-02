-- TVK Ward Complaint Portal — 0008_realtime_and_storage
-- Additive migration: ensures the private complaint-photos bucket exists,
-- publishes all dashboard tables to supabase_realtime, and broadcasts sanitized
-- ticket status events (no citizen PII) for live public tracking updates.

-- ============================================================
-- Private storage bucket for complaint issue & proof photos
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'complaint-photos',
  'complaint-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'complaint_photos_insert'
  ) then
    create policy "complaint_photos_insert"
      on storage.objects for insert to anon, authenticated
      with check (bucket_id = 'complaint-photos');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'complaint_photos_read'
  ) then
    create policy "complaint_photos_read"
      on storage.objects for select to anon, authenticated
      using (bucket_id = 'complaint-photos');
  end if;
end $$;

-- ============================================================
-- Supporting index for recent complaint queries
-- ============================================================
create index if not exists complaints_created_at_idx
  on public.complaints (created_at desc);

-- ============================================================
-- Publish portal tables to supabase_realtime
-- ============================================================
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'complaints',
    'complaint_updates',
    'complaint_photos',
    'wards',
    'zones',
    'users',
    'escalations'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end $$;

alter table public.complaints replica identity full;
alter table public.complaint_updates replica identity full;
alter table public.complaint_photos replica identity full;
alter table public.wards replica identity full;
alter table public.zones replica identity full;
alter table public.escalations replica identity full;

-- ============================================================
-- Sanitized public tracking broadcast trigger (no PII / no phone)
-- ============================================================
create or replace function public.broadcast_complaint_realtime()
returns trigger
language plpgsql
security definer
set search_path = public, realtime
as $$
declare
  v_ticket text;
  v_status text;
begin
  if tg_table_name = 'complaints' then
    v_ticket := new.ticket_no;
    v_status := new.status::text;
  elsif tg_table_name = 'complaint_updates' then
    select c.ticket_no, c.status::text
      into v_ticket, v_status
    from public.complaints c
    where c.id = new.complaint_id;
  elsif tg_table_name = 'complaint_photos' then
    if new.kind <> 'proof' then
      return new;
    end if;
    select c.ticket_no, c.status::text
      into v_ticket, v_status
    from public.complaints c
    where c.id = new.complaint_id;
  end if;

  if v_ticket is not null then
    perform realtime.send(
      jsonb_build_object(
        'ticket_no', v_ticket,
        'status', v_status,
        'event', tg_op
      ),
      'complaint_update',
      'tvk-track:' || v_ticket,
      false
    );
  end if;

  return new;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'complaints_broadcast_realtime'
      and tgrelid = 'public.complaints'::regclass
      and not tgisinternal
  ) then
    create trigger complaints_broadcast_realtime
      after insert or update on public.complaints
      for each row execute function public.broadcast_complaint_realtime();
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'complaint_updates_broadcast_realtime'
      and tgrelid = 'public.complaint_updates'::regclass
      and not tgisinternal
  ) then
    create trigger complaint_updates_broadcast_realtime
      after insert on public.complaint_updates
      for each row execute function public.broadcast_complaint_realtime();
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'complaint_photos_broadcast_realtime'
      and tgrelid = 'public.complaint_photos'::regclass
      and not tgisinternal
  ) then
    create trigger complaint_photos_broadcast_realtime
      after insert on public.complaint_photos
      for each row execute function public.broadcast_complaint_realtime();
  end if;
end $$;
