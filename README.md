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

## Staff logins (dev / bootstrap)

These accounts are defined in `lib/seed.ts:284` and `scripts/seed-data.mjs:44`. They work in dev mode, or after `npm run db:seed` against a configured Supabase project. `npm run db:seed -- --reset-passwords` restores the passwords below for accounts that already exist. Rotate every password before production.

| Role | Email | Password | Scope |
| --- | --- | --- | --- |
| super_admin | tvkariyappampalayamperur27@gmail.com | Admin@2026 | district |
| ward_admin | ward1@ariyappampalayam.tvk | Ward1@2026 | Ward 1 |
| ward_admin | ward2@ariyappampalayam.tvk | Ward2@2026 | Ward 2 |
| ward_admin | ward3@ariyappampalayam.tvk | Ward3@2026 | Ward 3 |
| ward_admin | ward4@ariyappampalayam.tvk | Ward4@2026 | Ward 4 |
| ward_admin | ward5@ariyappampalayam.tvk | Ward5@2026 | Ward 5 |
| ward_admin | ward6@ariyappampalayam.tvk | Ward6@2026 | Ward 6 |
| ward_admin | ward7@ariyappampalayam.tvk | Ward7@2026 | Ward 7 |
| ward_admin | ward8@ariyappampalayam.tvk | Ward8@2026 | Ward 8 |
| ward_admin | ward9@ariyappampalayam.tvk | Ward9@2026 | Ward 9 |
| ward_admin | ward10@ariyappampalayam.tvk | Ward10@2026 | Ward 10 |
| ward_admin | ward11@ariyappampalayam.tvk | Ward11@2026 | Ward 11 |
| ward_admin | ward12@ariyappampalayam.tvk | Ward12@2026 | Ward 12 |
| ward_admin | ward13@ariyappampalayam.tvk | Ward13@2026 | Ward 13 |
| ward_admin | ward14@ariyappampalayam.tvk | Ward14@2026 | Ward 14 |
| ward_admin | ward15@ariyappampalayam.tvk | Ward15@2026 | Ward 15 |
| zonal_admin | zone1@ariyappampalayam.tvk | Zone1@2026 | Zone 1 |
| zonal_admin | zone2@ariyappampalayam.tvk | Zone2@2026 | Zone 2 |
| zonal_admin | zone3@ariyappampalayam.tvk | Zone3@2026 | Zone 3 |
| zonal_admin | zone4@ariyappampalayam.tvk | Zone4@2026 | Zone 4 |
| zonal_admin | zone5@ariyappampalayam.tvk | Zone5@2026 | Zone 5 |
| zonal_admin | zone6@ariyappampalayam.tvk | Zone6@2026 | Zone 6 |
| zonal_admin | zone7@ariyappampalayam.tvk | Zone7@2026 | Zone 7 |
| zonal_admin | zone8@ariyappampalayam.tvk | Zone8@2026 | Zone 8 |
| zonal_admin | zone9@ariyappampalayam.tvk | Zone9@2026 | Zone 9 |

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