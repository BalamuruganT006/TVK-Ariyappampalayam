-- TVK Ward Complaint Portal — 0009_photo_buckets_and_staff_rls
-- Additive migration:
-- 1. Ensures dedicated private storage buckets exist for all photo upload places
--    (issue-photos for citizen complaints, proof-photos for resolution proofs,
--    and complaint-photos as fallback).
-- 2. Adds scoped staff INSERT RLS policies on complaint_photos and
--    complaint_updates (dropped in 0003 when closing direct public inserts).

-- ============================================================
-- Storage buckets for all photo upload places
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'complaint-photos',
    'complaint-photos',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'issue-photos',
    'issue-photos',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']
  ),
  (
    'proof-photos',
    'proof-photos',
    false,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp']
  )
on conflict (id) do update set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ============================================================
-- Storage policies for issue-photos and proof-photos
-- ============================================================
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'issue_photos_insert'
  ) then
    create policy "issue_photos_insert"
      on storage.objects for insert to anon, authenticated
      with check (bucket_id = 'issue-photos');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'issue_photos_read'
  ) then
    create policy "issue_photos_read"
      on storage.objects for select to anon, authenticated
      using (bucket_id = 'issue-photos');
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'proof_photos_insert'
  ) then
    create policy "proof_photos_insert"
      on storage.objects for insert to authenticated
      with check (
        bucket_id = 'proof-photos'
        and (
          public.is_super_admin()
          or (
            public.is_ward_admin()
            and (storage.foldername(name))[1] = 'proof'
            and (storage.foldername(name))[2] = public.admin_ward_id()::text
          )
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and policyname = 'proof_photos_read'
  ) then
    create policy "proof_photos_read"
      on storage.objects for select to anon, authenticated
      using (bucket_id = 'proof-photos');
  end if;
end $$;

-- ============================================================
-- Staff INSERT policies for complaint_photos and complaint_updates
-- ============================================================
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'complaint_photos'
      and policyname = 'photos_insert_staff'
  ) then
    create policy "photos_insert_staff"
      on public.complaint_photos for insert to authenticated
      with check (
        kind = 'proof'
        and (
          public.is_super_admin()
          or (
            public.is_ward_admin()
            and exists (
              select 1 from public.complaints c
              where c.id = complaint_id and c.ward_id = public.admin_ward_id()
            )
          )
        )
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'complaint_updates'
      and policyname = 'updates_insert_staff'
  ) then
    create policy "updates_insert_staff"
      on public.complaint_updates for insert to authenticated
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
  end if;
end $$;
