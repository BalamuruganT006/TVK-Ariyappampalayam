# TVK Ward Complaint Portal

Public complaint system for the Arisipalayam ward (Arisipalayam, Salem), Tamil-first UI with an English toggle. **Built against Next.js 16 — read the bundled docs in `node_modules/next/dist/docs/` before editing.**

Important conventions for this repo:

- Next 16: `middleware` is renamed to `proxy.ts` (export `proxy`). Request APIs (`params`, `cookies`) are async only.
- Env vars live in `.env.local` — copy from `.env.local.example`.
- With no Supabase project configured and `NEXT_PUBLIC_TVK_DEV_MODE=true`, the public flow (OTP, SMS, complaint filing, tracking) runs fully simulated so you can demo without infra.
- SMS goes through an adapter in `lib/sms/index.ts`. Default provider logs to the console; `SMS_PROVIDER=msg91` enables real sends. DLT template registration is required before production SMS.

## Getting started

```bash
npm install
cp .env.local.example .env.local   # keep dev-mode=true for now
npm run dev
# open http://localhost:3000
```

## Database setup (when you create a Supabase project)

1. Create a project at https://supabase.com.
2. Run `db/migrations/0001_init.sql` in the SQL editor.
3. Create a private Storage bucket named `complaint-photos`.
4. Enable Phone auth provider (OTP) in Authentication → Providers.
5. Promote the first admin by inserting a row into `public.users` with `role = 'super_admin'` for your auth user.
6. Fill `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` and set `NEXT_PUBLIC_TVK_DEV_MODE=false`.

## Security notes

- Row-level security is the enforcement layer. Ward admins physically cannot read other wards' rows (`ward_id = admin_ward_id()`), even with a crafted API call.
- Public tracking goes through the `SECURITY DEFINER` function `track_complaint_search` — citizens never get direct SELECT access to `complaints`.
- No service-role key ever reaches the browser. Photos live in a private bucket served by signed URLs.

## Scripts

- `npm run dev` — development server
- `npm run build` — production build
- `npm run lint` — ESLint
- `npx tsc --noEmit` — typecheck

## Roadmap

Public form, OTP, auto ward detect, photo compression, ticket generation and tracking are implemented. Ward/super admin dashboards, the 15-minute escalation cron, real SMS, and reports are next.