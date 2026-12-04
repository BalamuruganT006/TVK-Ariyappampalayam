create table if not exists public.rate_limits (
  key text primary key,
  window_started_at timestamptz not null default now(),
  count integer not null default 0
);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public;
revoke all on table public.rate_limits from anon, authenticated;
grant select, insert, update, delete on table public.rate_limits to service_role;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_count integer;
begin
  if p_key is null or char_length(p_key) = 0 or p_limit <= 0 or p_window_seconds <= 0 then
    return false;
  end if;

  insert into public.rate_limits (key, window_started_at, count)
  values (p_key, v_now, 1)
  on conflict (key) do update
  set
    count = case
      when public.rate_limits.window_started_at <= v_now - make_interval(secs => p_window_seconds) then 1
      else public.rate_limits.count + 1
    end,
    window_started_at = case
      when public.rate_limits.window_started_at <= v_now - make_interval(secs => p_window_seconds) then v_now
      else public.rate_limits.window_started_at
    end
  returning count into v_count;

  return v_count <= p_limit;
end $$;

revoke all on function public.consume_rate_limit(text, integer, integer) from public;
revoke all on function public.consume_rate_limit(text, integer, integer) from anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer) to service_role;

create or replace function public.set_complaint_due_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.due_at is null then
    new.due_at := coalesce(new.created_at, now()) + interval '48 hours';
  end if;
  return new;
end $$;

drop trigger if exists complaints_set_due_at on public.complaints;
create trigger complaints_set_due_at
  before insert on public.complaints
  for each row execute function public.set_complaint_due_at();

drop policy if exists complaints_update_staff on public.complaints;
create policy complaints_update_staff
  on public.complaints for update to authenticated
  using (
    public.is_super_admin()
    or (public.is_ward_admin() and ward_id = public.admin_ward_id())
  )
  with check (
    public.is_super_admin()
    or (public.is_ward_admin() and ward_id = public.admin_ward_id())
  );

drop policy if exists complaints_insert_public on public.complaints;
drop policy if exists photos_insert_public on public.complaint_photos;
drop policy if exists updates_insert on public.complaint_updates;

drop policy if exists complaint_photos_insert on storage.objects;
drop policy if exists complaint_photos_read on storage.objects;
drop policy if exists issue_photos_insert on storage.objects;
drop policy if exists issue_photos_read on storage.objects;
drop policy if exists proof_photos_insert on storage.objects;
drop policy if exists proof_photos_read on storage.objects;

update storage.buckets
set file_size_limit = 2097152
where id in ('complaint-photos', 'issue-photos', 'proof-photos');

revoke all on function public.file_complaint(
  uuid, text, text, text, text, double precision, double precision, text, text[]
) from public;
revoke all on function public.file_complaint(
  uuid, text, text, text, text, double precision, double precision, text, text[]
) from anon, authenticated;
grant execute on function public.file_complaint(
  uuid, text, text, text, text, double precision, double precision, text, text[]
) to service_role;

revoke all on function public.track_complaint_search(text, text) from public;
revoke all on function public.track_complaint_search(text, text) from anon, authenticated;
grant execute on function public.track_complaint_search(text, text) to service_role;
