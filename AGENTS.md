<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project rules

- App Router with `app/[locale]`; locales are `ta` and `en`, with `ta` default and forced locale prefix.
- Supabase SSR clients live in `lib/supabase`; service-role credentials must stay server-only.
- Staff roles are `ward_admin`, `zonal_admin`, and `super_admin`; scope checks must exist in both layouts and actions.
- SQL migrations are additive and live in `db/migrations`; never use destructive schema or data commands on live data.
- Public tracking responses must never include phone numbers.
- Forms use Zod in `lib/validation.ts`; keep server validation authoritative.
- Verify changes with `npm run lint`, `npx tsc --noEmit`, `npm run build`, and `npm test`.
- Do not commit `.env.local`, secrets, citizen phone numbers, or generated build output.
- Do not deploy from this workspace; the human partner handles Vercel deployment.
