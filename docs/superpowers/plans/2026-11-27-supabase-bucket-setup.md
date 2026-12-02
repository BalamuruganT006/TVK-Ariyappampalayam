# Supabase bucket setup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a repeatable, data-preserving Supabase setup command that creates the private `complaint-photos` bucket and verifies it.

**Architecture:** A small SQL migration owns bucket and Storage policy state. A Node command applies that SQL through `pg` with `DATABASE_URL`, then verifies bucket metadata through the Supabase service client. Tests exercise the migration and command against the configured project without touching ward, zone, staff or complaint rows.

**Tech Stack:** Node 22+, `pg` 8.23.1, `@supabase/supabase-js` 2.x, PostgreSQL/Supabase Storage, ESLint 9, TypeScript 5, Next.js 16.3.5.

**Spec:** `docs/superpowers/specs/2026-11-27-supabase-bucket-setup-design.md`

## Global Constraints

- Bucket id and name: `complaint-photos`.
- Bucket must be private: `public = false`.
- File size limit: `5242880` bytes.
- Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`.
- Storage policy names: `complaint_photos_insert`, `complaint_photos_read`; the anon SELECT policy stays because `components/track-form.tsx:59` signs URLs with the browser anon client.
- Preserve existing data. Do not re-run `db/migrations/0004_seed_ariyappampalayam.sql` or `scripts/seed-admins.mjs`.
- Do not change complaint tables, RLS on public tables, app code or auth users.
- Do not enable pg_cron or schedule cron jobs.
- Use `DATABASE_URL` with `pg` for SQL execution and `SUPABASE_SERVICE_ROLE_KEY` for verification.
- Do not add code comments.
- Do not commit changes; the user has not asked for a commit.

## Review Focus

- Repeated runs: `npm run db:setup` must succeed twice without duplicate bucket or policy errors; pinned in Task 2 step 4.
- Existing data: ward, zone, staff and complaint counts must be identical before and after setup; pinned in Task 2 step 5.
- Private bucket with anon read: bucket must be `public = false` while `complaint_photos_read` still grants anon SELECT; pinned in Task 1 step 4.
- Upload limits: exact size limit and MIME types must survive re-application; pinned in Task 1 step 4.
- Missing config: blank `DATABASE_URL` must fail with `Missing DATABASE_URL` and no secret value in output; pinned in Task 2 step 6.

---

### Task 1: Bucket SQL migration and verification test

**Files:**
- Create: `scripts/lib/load-env.mjs`
- Create: `scripts/test-supabase-setup.mjs`
- Create: `db/migrations/0005_storage_bucket.sql`
- Modify: `package.json`

**Interfaces:**
- Consumes: `DATABASE_URL` and the keys in `.env.local`.
- Produces: `loadEnvLocal()` from `scripts/lib/load-env.mjs`, migration path `db/migrations/0005_storage_bucket.sql`, npm script `test:setup`.

- [ ] **Step 1: Create env helper and write the failing test**

`scripts/lib/load-env.mjs` must export `loadEnvLocal()` that reads `.env.local` and sets only undefined keys, matching the loader in `scripts/seed-admins.mjs:6-33`.

`scripts/test-supabase-setup.mjs` must call `loadEnvLocal()`, apply `db/migrations/0005_storage_bucket.sql` with `new Client({ connectionString: process.env.DATABASE_URL })`, and assert:

```js
assert.equal(rows.length, 1)
assert.equal(rows[0].public, false)
assert.equal(Number(rows[0].file_size_limit), 5242880)
assert.deepEqual([...rows[0].allowed_mime_types].sort(), ["image/jpeg", "image/png", "image/webp"])
assert.equal(policyRows.length, 2)
```

`rows` comes from `storage.buckets` where `id = 'complaint-photos'`. `policyRows` comes from `pg_policies` filtered to `schemaname = 'storage'`, `tablename = 'objects'` and policy names `complaint_photos_insert`, `complaint_photos_read`. Add `"test:setup": "node scripts/test-supabase-setup.mjs"` to `package.json`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:setup`

Expected: FAIL with `ENOENT` for `db/migrations/0005_storage_bucket.sql`.

- [ ] **Step 3: Implement the migration**

Create `db/migrations/0005_storage_bucket.sql` with:

- `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('complaint-photos', 'complaint-photos', false, 5242880, array['image/jpeg','image/png','image/webp']) on conflict (id) do update set name = excluded.name, public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types`.
- `drop policy if exists complaint_photos_insert on storage.objects`, then `create policy complaint_photos_insert on storage.objects for insert to anon, authenticated with check (bucket_id = 'complaint-photos')`.
- `drop policy if exists complaint_photos_read on storage.objects`, then `create policy complaint_photos_read on storage.objects for select to anon, authenticated using (bucket_id = 'complaint-photos')`.
- No table writes and no seed calls.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:setup`

Expected: PASS with no assertion errors.

### Task 2: Repeatable setup command and docs

**Files:**
- Create: `scripts/setup-supabase.mjs`
- Modify: `package.json`
- Modify: `README.md`

**Interfaces:**
- Consumes: `loadEnvLocal()` from Task 1, `db/migrations/0005_storage_bucket.sql` from Task 1.
- Produces: `npm run db:setup` with output lines `PASS bucket complaint-photos is private`, `PASS file size limit is 5242880`, `PASS allowed MIME types are image/jpeg, image/png, image/webp`.

- [ ] **Step 1: Verify command is missing**

Run: `npm run db:setup`

Expected: FAIL with `Missing script: db:setup`.

- [ ] **Step 2: Implement the setup command**

`scripts/setup-supabase.mjs` must call `loadEnvLocal()`, require `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` with `Missing <name>` errors, execute the SQL file with `pg.Client`, then verify with `createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } }).storage.getBucket('complaint-photos')`. Assert the three values in the Interfaces block and print exactly those three PASS lines. Error messages must not print env values. Add `"db:setup": "node scripts/setup-supabase.mjs"` to `package.json`.

- [ ] **Step 3: Update README**

Replace the manual bucket step with `npm run db:setup`. Keep the migration order `0001_init.sql`, `0002_admin.sql`, `0003_zones_roles.sql`, `0004_seed_ariyappampalayam.sql` documented as the fresh-project path, and state that `db:setup` only adds the bucket and policies.

- [ ] **Step 4: Verify idempotency**

Run: `npm run db:setup; npm run db:setup`

Expected: both runs PASS with no duplicate bucket or policy errors.

- [ ] **Step 5: Verify data preservation**

Run a `pg` query before and after `npm run db:setup`:

```sql
select
  (select count(*) from public.wards) as wards,
  (select count(*) from public.zones) as zones,
  (select count(*) from public.users) as users,
  (select count(*) from public.complaints) as complaints;
```

Expected: all four counts are unchanged and `npm run db:verify` exits 0.

- [ ] **Step 6: Verify missing config**

Run: `DATABASE_URL= node scripts/setup-supabase.mjs`

Expected: exit 1 with stderr containing `Missing DATABASE_URL` and no env value.

- [ ] **Step 7: Full project verification**

Run: `npm run test:setup; npm run db:verify; npm run lint; npm run typecheck; npm test; npm run build`

Expected: all exit 0. Lint may keep the existing three warnings from `lib/dev-store.ts:57`, `lib/dev-store.ts:310` and `lib/email.ts:3`.
