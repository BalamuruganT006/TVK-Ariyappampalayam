-- TVK Ward Complaint Portal — 0012_security_hardening
-- Additive hardening: function execute privileges, notification RLS, photo update scope,
-- and safe public ward listing (no phone numbers exposed to anon/public clients).

-- ---------------------------------------------------------------------------
-- 1) Lock down SECURITY DEFINER functions (defense in depth)
-- ---------------------------------------------------------------------------
revoke all on function public.run_escalation_check() from public;
revoke all on function public.run_escalation_check() from anon, authenticated;
grant execute on function public.run_escalation_check() to service_role;

revoke all on function public.auto_close_resolved() from public;
revoke all on function public.auto_close_resolved() from anon, authenticated;
grant execute on function public.auto_close_resolved() to service_role;

revoke all on function public.refresh_complaint_priority() from public;
revoke all on function public.refresh_complaint_priority() from anon, authenticated;
grant execute on function public.refresh_complaint_priority() to service_role;

revoke all on function public.archive_old_complaints() from public;
revoke all on function public.archive_old_complaints() from anon, authenticated;
grant execute on function public.archive_old_complaints() to service_role;

revoke all on function public.list_admin_emails() from public;
revoke all on function public.list_admin_emails() from anon, authenticated;
grant execute on function public.list_admin_emails() to authenticated;

revoke all on function public.mark_notification_read(uuid) from public;
revoke all on function public.mark_notification_read(uuid) from anon, authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;

revoke all on function public.unread_notification_count() from public;
revoke all on function public.unread_notification_count() from anon, authenticated;
grant execute on function public.unread_notification_count() to authenticated;

revoke all on function public.count_recent_complaints(text) from public;
revoke all on function public.count_recent_complaints(text) from anon, authenticated;
grant execute on function public.count_recent_complaints(text) to service_role;

-- ---------------------------------------------------------------------------
-- 2) Notifications: only service_role inserts; users can only mark own rows read
-- ---------------------------------------------------------------------------
drop policy if exists notifications_insert_system on public.notifications;
create policy notifications_insert_service
  on public.notifications for insert to service_role
  with check (true);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = auth.uid() or public.is_super_admin())
  with check (user_id = auth.uid() or public.is_super_admin());

-- ---------------------------------------------------------------------------
-- 3) Complaint photos: staff updates must stay within same complaint/ward scope
-- ---------------------------------------------------------------------------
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
  with check (
    public.is_super_admin()
    or (
      public.is_ward_admin()
      and exists (
        select 1 from public.complaints c
        where c.id = complaint_id and c.ward_id = public.admin_ward_id()
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 4) Public ward listing without phone numbers
-- ---------------------------------------------------------------------------
create or replace function public.list_public_wards()
returns table (
  id uuid,
  ward_number integer,
  name_ta text,
  name_en text,
  zone_id uuid,
  incharge_name text
)
language sql
stable
security definer
set search_path = public
as $$
  select w.id, w.ward_number, w.name_ta, w.name_en, w.zone_id, w.incharge_name
  from public.wards w
  where w.active = true
  order by w.ward_number;
$$;

revoke all on function public.list_public_wards() from public;
grant execute on function public.list_public_wards() to anon, authenticated, service_role;

revoke select on table public.wards from anon;
revoke select on table public.zones from anon;
grant select on table public.wards to authenticated;
grant select on table public.zones to authenticated;
