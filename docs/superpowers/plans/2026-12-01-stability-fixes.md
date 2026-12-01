# Stability Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the TVK portal lint, type-check, build and run without known runtime/database defects while preserving all live data and existing wording.

**Architecture:** Keep the current Next.js App Router, Supabase SSR clients, next-intl routing and SQL-migration approach. Add small pure utility modules for validation and action error handling, wire them into existing server actions and client forms, add additive SQL migrations only, and expand existing browser/realtime verification.

**Tech Stack:** Next.js 16.3.5, React 19.2.8, TypeScript, next-intl 4, Supabase SSR/JS, Zod 4, Node test runner, ESLint 9.

**Spec:** User requirements in the current session. No separate spec file was supplied.

## Global Constraints

- Branch is `fix/stability`. Commit after each fix group.
- Use `.env.local`; never print or commit secrets or personal data.
- Ask before live database writes, Vercel deploys, or deleting files.
- Never delete, reset, truncate, reseed or overwrite live data.
- Forbidden SQL: `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, `DELETE` without a precise `WHERE`, `supabase db reset`, `prisma migrate reset`, `drizzle-kit push --force`, schema recreation.
- Schema changes are additive migrations only. Show SQL and wait for approval before applying.
- Record read-only row counts before and after any DB change.
- Do not redesign UI or change wording. Fix broken behavior only.
- No `@ts-ignore`, `any` shortcuts or disabled ESLint rules.

## Review Focus

- Invalid or oversized uploads must be rejected server-side and client-side with bilingual messages.
- Citizen phone numbers must never appear in public tracking responses or browser logs.
- Staff data access must remain scoped to ward, zone or global role.
- Mutations must refresh visible dashboards through revalidation and realtime without stale UI.
- Every locale route must resolve with working links, localized boundaries and no hydration errors.

---

### Task 1: Guardrails and lint cleanup

**Files:**
- Modify: `AGENTS.md`
- Modify: `lib/dev-store.ts`
- Modify: `lib/email.ts`
- Test: `npm run lint`

**Interfaces:**
- Consumes: existing lint output.
- Produces: clean lint with no warnings.

- [ ] **Step 1: Run the failing check**

Run: `npm run lint`
Expected: 3 warnings.

- [ ] **Step 2: Apply minimal cleanup**

Remove unused bindings without changing behavior. Add project rules to `AGENTS.md`.

- [ ] **Step 3: Run the passing check**

Run: `npm run lint`
Expected: no warnings or errors.

- [ ] **Step 4: Commit**

Commit: `chore: add stability rules and clear lint warnings`

### Task 2: Validation and safe action errors

**Files:**
- Create: `lib/stability.ts`
- Create: `scripts/test-stability.mjs`
- Modify: `package.json`
- Modify: `lib/actions.ts`
- Modify: `components/complaint-form.tsx`
- Modify: `components/admin/proof-photo-upload.tsx`
- Test: `node scripts/test-stability.mjs`

**Interfaces:**
- Consumes: Zod 4, existing `phoneSchema`, existing message keys.
- Produces: `normalizeIndianPhone`, `validatePhotoName`, `safeActionError`, `actionErrorKey`.

- [ ] **Step 1: Write failing tests**

Add tests for 10-digit Indian phone normalization, invalid phone rejection, jpg/png/webp file names, 5 MB limit, path traversal rejection and safe error-key fallback.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node scripts/test-stability.mjs`
Expected: FAIL because `lib/stability.ts` does not exist.

- [ ] **Step 3: Implement utilities**

Implement pure exported helpers in `lib/stability.ts` and wire them into submit/upload paths.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node scripts/test-stability.mjs`
Expected: PASS.

- [ ] **Step 5: Commit**

Commit: `fix: harden form and upload validation`

### Task 3: Runtime boundaries, locale links and dashboard freshness

**Files:**
- Create: `app/[locale]/error.tsx`
- Modify: route pages under `app/[locale]`
- Modify: `components/site-header.tsx`
- Modify: `components/admin/admin-login-form.tsx`
- Modify: `lib/realtime.ts`
- Modify: `components/complaint-realtime.tsx`
- Test: `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test`

**Interfaces:**
- Consumes: existing `ComplaintRealtime`, next-intl routing, existing translation keys.
- Produces: localized error boundary, dynamic dashboard/track pages, realtime on all dashboards.

- [ ] **Step 1: Write failing static assertions**

Add assertions to `scripts/test-stability.mjs` for dynamic exports on dashboard/track pages and realtime mounts on dashboard pages.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node scripts/test-stability.mjs`
Expected: FAIL for missing dynamic exports/realtime mounts.

- [ ] **Step 3: Implement boundaries, dynamic rendering and route fixes**

Add localized error boundary, dynamic exports, locale-safe links and realtime mounts.

- [ ] **Step 4: Run all checks**

Run: `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

Commit: `fix: harden routes, realtime and dashboard freshness`

### Task 4: Additive database migration draft

**Files:**
- Create: `db/migrations/0008_stability_additive.sql`
- Modify: `scripts/test-stability.mjs`
- Test: `node scripts/test-stability.mjs`

**Interfaces:**
- Consumes: existing schema in `db/migrations/0001-0007`.
- Produces: reviewed SQL only. No DB changes are applied.

- [ ] **Step 1: Write failing migration safety tests**

Assert the migration contains no forbidden statements and does contain additive identifiers for `complaint_no`, proof/history policies, buckets and indexes.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node scripts/test-stability.mjs`
Expected: FAIL because migration file is absent.

- [ ] **Step 3: Write additive SQL**

Create the migration file only. Do not apply it.

- [ ] **Step 4: Run tests to verify they pass and show SQL**

Run: `node scripts/test-stability.mjs`
Expected: PASS. Show the SQL to the user and wait for approval before applying.

- [ ] **Step 5: Commit**

Commit: `feat: add additive stability migration draft`

### Task 5: Verification and report

**Files:**
- Modify: `AGENTS.md`
- Test: `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test`, browser smoke tests

**Interfaces:**
- Consumes: all prior tasks.
- Produces: final PASS/FAIL report and manual steps.

- [ ] **Step 1: Run static verification**

Run all static checks and record exact results.

- [ ] **Step 2: Run browser tests**

Use browser automation for the requested flows that can run locally without live DB writes.

- [ ] **Step 3: Report limits**

Report any flow requiring live DB or Vercel access as blocked pending explicit approval.
