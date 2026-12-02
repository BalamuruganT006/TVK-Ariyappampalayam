# Supabase bucket setup design

## Intent
- Make the configured Supabase project complete for the TVK portal without overwriting existing wards, zones, admins or complaints.
- `db/migrations/0001_init.sql` through `0004_seed_ariyappampalayam.sql` already define tables, RLS, RPCs and seed data. The private Storage bucket `complaint-photos` is still a manual README step, and there is no repeatable setup command.

## Goals
- Create bucket `complaint-photos` as private, 5 MB limit, JPEG/PNG/WebP only.
- Re-assert Storage policies for insert and read on that bucket without changing table data.
- Provide `npm run db:setup` using existing `.env.local` credentials.
- Verify bucket presence and keep `npm run db:verify` passing.

## Non-goals
- Do not re-run `db/migrations/0004_seed_ariyappampalayam.sql` or `scripts/seed-admins.mjs`.
- Do not change complaint tables, RLS on public tables, app code or auth users.
- Do not enable pg_cron or schedule cron jobs.

## Anti-goals
- Wiping or rewriting existing ward incharge names, zone assignments or staff roles.

## Constraints
- `.env.local` already has `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL`.
- The user chose preserve existing data, so changes must be additive and idempotent.
- `components/track-form.tsx:59` creates signed URLs with the browser anon client, so the anon SELECT policy on `storage.objects` for `complaint-photos` must stay. Locking it down needs a separate server-side signing endpoint.
- Follow Next.js 16 conventions from `AGENTS.md`; no new comments in code.

## Approaches
- SQL-only: add `db/migrations/0005_storage_bucket.sql` and document a manual SQL Editor run. Least code, but easy to forget and no automated verification.
- Migration plus script (chosen): add the SQL migration and `scripts/setup-supabase.mjs`, which applies the bucket statements and verifies the bucket. Repeatable and matches existing `db:seed` / `db:verify` patterns.
- Full re-bootstrap: rejected because `0004_seed_ariyappampalayam.sql` updates ward rows by `ward_number` and would overwrite live edits.

## Implementation
- Create `db/migrations/0005_storage_bucket.sql` with an idempotent bucket upsert and policy re-assertion for `complaint-photos`.
- Create `scripts/setup-supabase.mjs` that loads `.env.local` like the existing scripts, executes the SQL through `pg` using `DATABASE_URL`, then checks `storage.buckets` through the service client.
- Add `db:setup` to `package.json`.
- Update `README.md` so the manual bucket step becomes `npm run db:setup`, while keeping migration order clear.
- Run `npm run db:setup`, `npm run db:verify`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.

## Left to builder
- Use `DATABASE_URL` with `pg` for SQL execution and the service client for verification, since `pg` is already a devDependency and avoids embedding SQL in the script.
