-- TVK Ward Complaint Portal — 0002_admin
-- Run AFTER 0001_init.sql.
-- Adds: notifications channel update, in-app notification RLS,
--       escalation cron job, admin-user management helpers.

-- ============================================================
-- Extend notifications channel to include email
-- ============================================================
-- Drop the existing check and re-add it with 'email' included.
alter table public.notifications
  drop constraint if exists notifications_channel_check;

alter table public.notifications
  add constraint notifications_channel_check
  check (channel in ('inapp', 'email', 'sms', 'whatsapp'));

-- Allow the default channel to be inapp (no SMS dependency)
alter table public.notifications
  alter column channel set default 'inapp';

-- ============================================================
-- Notification RLS: each staff member sees only their own
-- ============================================================
drop policy if exists notifications_staff on public.notifications;

create policy notifications_read_own
  on public.notifications for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

create policy notifications_insert_system
  on public.notifications for insert to authenticated
  with check (true);

create policy notifications_update_own
  on public.notifications for update to authenticated
  using (user_id = auth.uid() or public.is_super_admin())
  with check (true);

-- ============================================================
-- Mark notification read helper
-- ============================================================
create or replace function public.mark_notification_read(p_id uuid)
returns void
language sql security definer set search_path = public as $$
  update public.notifications
  set read_at = now()
  where id = p_id and user_id = auth.uid();
$$;

-- ============================================================
-- Unread notification count helper
-- ============================================================
create or replace function public.unread_notification_count()
returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int
  from public.notifications
  where user_id = auth.uid() and read_at is null;
$$;

-- ============================================================
-- Escalation engine (called by pg_cron every 15 minutes)
-- ============================================================
-- Prerequisites: pg_cron extension must be enabled in your Supabase project.
--   Dashboard → Database → Extensions → pg_cron → Enable
-- ============================================================

create or replace function public.run_escalation_check()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_row record;
  v_now timestamptz := now();
  v_super_admin_id uuid;
begin
  -- Pick the first active super_admin to receive escalation notifications.
  select id into v_super_admin_id
  from public.users
  where role = 'super_admin' and active
  limit 1;

  for v_row in
    select c.id, c.ticket_no, c.due_at, c.category,
           c.ward_id, c.assigned_to,
           w.incharge_name, w.incharge_phone,
           (extract(epoch from (v_now - c.due_at)) / 3600)::int as overdue_hours
    from public.complaints c
    join public.wards w on w.id = c.ward_id
    where c.status in ('NEW', 'ASSIGNED', 'IN_PROGRESS')
  loop
    -- Level 1: due_at passed
    if v_row.overdue_hours >= 0 then
      insert into public.escalations (complaint_id, level, notified_user_id)
      values (v_row.id, 1, v_row.assigned_to)
      on conflict (complaint_id, level) do nothing;

      if found then
        insert into public.complaint_updates (complaint_id, actor_id, action, note)
        values (v_row.id, null, 'escalated', 'Level 1: SLA deadline passed.')
        on conflict do nothing;
      end if;
    end if;

    -- Level 2: overdue by 24h → alert super admin
    if v_row.overdue_hours >= 24 then
      insert into public.escalations (complaint_id, level, notified_user_id)
      values (v_row.id, 2, v_super_admin_id)
      on conflict (complaint_id, level) do nothing;

      if found and v_super_admin_id is not null then
        insert into public.notifications (user_id, channel, payload)
        values (
          v_super_admin_id,
          'inapp',
          jsonb_build_object(
            'type', 'escalation_level2',
            'complaint_id', v_row.id,
            'ticket_no', v_row.ticket_no,
            'category', v_row.category,
            'overdue_hours', v_row.overdue_hours,
            'incharge_name', v_row.incharge_name,
            'incharge_phone', v_row.incharge_phone
          )
        );
        insert into public.complaint_updates (complaint_id, actor_id, action, note)
        values (v_row.id, null, 'escalated', 'Level 2: Super admin notified.');
      end if;
    end if;

    -- Level 3: overdue by 72h → critical flag
    if v_row.overdue_hours >= 72 then
      insert into public.escalations (complaint_id, level, notified_user_id)
      values (v_row.id, 3, v_super_admin_id)
      on conflict (complaint_id, level) do nothing;

      if found and v_super_admin_id is not null then
        insert into public.notifications (user_id, channel, payload)
        values (
          v_super_admin_id,
          'inapp',
          jsonb_build_object(
            'type', 'escalation_level3',
            'complaint_id', v_row.id,
            'ticket_no', v_row.ticket_no,
            'category', v_row.category,
            'overdue_hours', v_row.overdue_hours,
            'incharge_name', v_row.incharge_name,
            'incharge_phone', v_row.incharge_phone
          )
        );
        insert into public.complaint_updates (complaint_id, actor_id, action, note)
        values (v_row.id, null, 'escalated', 'Level 3: Critical — district head flagged.');
      end if;
    end if;
  end loop;
end $$;

-- Schedule the escalation check every 15 minutes.
-- Run this block separately AFTER enabling pg_cron (requires superuser).
-- select cron.schedule(
--   'escalation-check',
--   '*/15 * * * *',
--   $$ select public.run_escalation_check(); $$
-- );

-- ============================================================
-- Auto-close RESOLVED complaints after 72 hours
-- ============================================================
create or replace function public.auto_close_resolved()
returns void
language sql security definer set search_path = public as $$
  update public.complaints
  set status = 'CLOSED', closed_at = now()
  where status = 'RESOLVED'
    and resolved_at < now() - interval '72 hours';
$$;

-- Schedule auto-close every hour.
-- select cron.schedule(
--   'auto-close-resolved',
--   '0 * * * *',
--   $$ select public.auto_close_resolved(); $$
-- );

-- ============================================================
-- Super admin: admin user management helpers
-- ============================================================

-- Allow super admin to view auth.users emails for admin management.
-- This is a SECURITY DEFINER function that safely exposes only what's needed.
create or replace function public.list_admin_emails()
returns table (id uuid, email text)
language sql stable security definer set search_path = public as $$
  select au.id, au.email
  from auth.users au
  join public.users pu on pu.id = au.id
  where pu.role in ('ward_admin', 'super_admin')
    and public.is_super_admin();
$$;

-- ============================================================
-- Complaint priority auto-update (higher priority = older + overdue)
-- ============================================================
create or replace function public.refresh_complaint_priority()
returns void
language sql security definer set search_path = public as $$
  update public.complaints
  set priority = case
    when due_at < now() - interval '72 hours' then 3
    when due_at < now() - interval '24 hours' then 2
    when due_at < now() then 1
    else 0
  end
  where status in ('NEW', 'ASSIGNED', 'IN_PROGRESS');
$$;

-- ============================================================
-- Seed: first super admin setup instructions
-- ============================================================
-- After running this migration:
-- 1. Create the super admin in Supabase Auth Dashboard (email + password).
-- 2. Find their UUID in auth.users.
-- 3. Run: update public.users set role = 'super_admin', active = true
--          where id = '<super-admin-uuid>';
-- 4. For ward admins: same process, then set role = 'ward_admin', ward_id = <ward-uuid>.
-- ============================================================
