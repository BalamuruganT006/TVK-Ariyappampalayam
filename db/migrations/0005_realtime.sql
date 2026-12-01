-- TVK Ward Complaint Portal — 0005_realtime
-- Publish complaint tables for live staff-view refreshes.

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'complaints'
  ) then
    alter publication supabase_realtime add table public.complaints;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'complaint_updates'
  ) then
    alter publication supabase_realtime add table public.complaint_updates;
  end if;
end $$;

alter table public.complaints replica identity full;
alter table public.complaint_updates replica identity full;
