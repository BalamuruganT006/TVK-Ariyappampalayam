# TVK Ward Complaint Portal — Project Plan

**Version:** 1.0
**Date:** 19 September 2026
**Scope:** Replace/upgrade the existing Arisipalayam ward complaint form with a three-tier complaint management system (public → ward admin → super admin), themed to match the TVK visual identity.

---

## 0. Before anything else: branding permission

Reproducing the TVK *design language* — crimson/gold palette, section rhythm, card layouts, Tamil-first typography — is fine and is what this plan assumes.

Reproducing the party's **logo, flag artwork, leader photographs, or site code** is not, unless the district/ward unit authorises it in writing. A complaint portal that looks official carries real responsibility, so before launch:

- [ ] Written approval from the ward/district TVK office
- [ ] Official asset kit (logo SVG, flag, approved colour values)
- [ ] Named accountable person for data handling
- [ ] A visible disclaimer stating who operates the site

---

## 1. Current state (from the live Arisipalayam page)

| Present | Missing |
|---|---|
| Public complaint form (name, phone, ward, category, description, photo) | Any form of login or identity verification |
| "Check existing complaint status" link | Ward admin interface |
| Ward dropdown | Super admin interface |
| Tamil UI | 48-hour SLA clock |
| | Escalation / notification engine |
| | Proof-of-resolution photo requirement |
| | Location capture |
| | TVK branding |

**Immediate defects to fix**

1. Phone number is not optional — this breaks callback and escalation entirely.
2. No location beyond ward dropdown — a photo of a problem without a location is not actionable.
3. Ward selected manually — most citizens don't know their ward number. Auto-detect from GPS/pincode with dropdown fallback.
4. No visible ticket number or expected resolution date on submission.
5. Uncompressed photo upload — phone photos are 3–5 MB and will cost bandwidth and storage.

---

## 2. Roles and permissions

No SMS/OTP anywhere in this system. Public filing is open (no login at all); staff accounts use plain username + password.

| Role | Auth | Can do |
|---|---|---|
| **Public** | None — open form | File complaint, upload photos, track own complaint by ticket number, view ward contact directory |
| **Ward Admin** | Username + password, tied to one ward | View **only their ward's** complaints, accept, update progress, close with mandatory proof photo, reject with reason |
| **Super Admin** | Username + password (+ optional 2FA app, e.g. TOTP) | View all wards and statuses, see escalation queue with incharge contact numbers, create/disable ward admins, reassign complaints, export reports |

Separation must be enforced at the **database level** (row-level security), not just hidden in the UI. A ward admin should be physically unable to query another ward's rows even with a crafted API call.

---

## 3. Data model

### wards
`id, ward_number, name_ta, name_en, district, incharge_name, incharge_phone, active`

### users
`id, username, password_hash, name, role (ward_admin | super_admin), ward_id (nullable), active, created_at, last_login`
*Public citizens are not accounts — they are just fields on the complaint row (see below).*

### complaints
`id, ticket_no, ward_id, category, description, citizen_name, citizen_phone, lat, lng, address_text, status, priority, created_at, due_at, assigned_to, resolved_at, closed_at, rejection_reason`

### complaint_photos
`id, complaint_id, url, kind (issue | proof), uploaded_by, created_at`

### complaint_updates
`id, complaint_id, actor_id, action, note, created_at`
*Append-only. Never edited or deleted — this is the audit trail.*

### escalations
`id, complaint_id, level (1 | 2 | 3), fired_at, notified_user_id`
*Unique index on (complaint_id, level) so a re-running cron cannot double-fire.*

### notifications
`id, user_id, channel (inapp | email), payload, sent_at, delivered_at, read_at, error`

---

## 4. Complaint lifecycle

```
NEW ──► ASSIGNED ──► IN_PROGRESS ──► RESOLVED ──► CLOSED
  │                                     ▲
  └──────────► REJECTED ────────────────┘
                (reason required)
```

**Rules**

- `NEW` is created the moment the citizen submits the form; `due_at = created_at + 48h`.
- Moving to `RESOLVED` requires at least one photo of `kind = proof`. Enforce server-side.
- `CLOSED` happens either by citizen confirmation or automatically 72h after `RESOLVED`.
- `REJECTED` requires a free-text reason of at least 20 characters and notifies the citizen by SMS.
- Only the super admin can reopen a closed complaint.

**Categories** (configurable, seed set)
குப்பை (garbage) · குடிநீர் (water supply) · தெரு விளக்கு (street light) · சாலை (roads) · கழிவுநீர் (drainage) · மின்சாரம் (electricity) · மற்றவை (other)

---

## 5. Escalation engine

Decide up front: **calendar hours, not working hours.** Simpler to explain, harsher, and easier to defend publicly. Write it into ward admin onboarding.

A scheduled job runs every 15 minutes and evaluates open complaints:

| Trigger | Level | Action |
|---|---|---|
| `due_at − 12h`, still open | — | Reminder to assigned ward admin (in-app + email) |
| `due_at` passed | **1** | Mark overdue, second alert to ward admin, log escalation |
| `due_at + 24h`, still open | **2** | Alert **super admin**, showing ward name, incharge name and **incharge phone number** inline so they can call immediately |
| `due_at + 72h`, still open | **3** | Alert district head + flag on public dashboard |

**Implementation notes**

- Idempotency via the unique index on `(complaint_id, level)` — the job may safely run twice.
- Escalated complaints sort to the top of every dashboard with a red badge and a live overdue counter ("2 நாட்கள் 4 மணி நேரம் தாமதம்").
- Every escalation writes a `complaint_updates` row so the history is visible.
- Super admin dashboard has a dedicated **Escalation Queue** tab with one-tap call links (`tel:`) to each ward incharge.

---

## 6. Technology stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js 15 (App Router) + TypeScript | Matches how tvkvijay.com is built; good SEO; server actions simplify the API |
| Styling | Tailwind CSS with a tokens file | Fast, and re-themeable if party branding changes |
| i18n | `next-intl` | Tamil default, English toggle |
| Database | Supabase (Postgres) | Row-level security is the core of the three-tier access model |
| Auth | Supabase Auth, username + password | Public has no account at all; ward/super admin accounts only |
| Storage | Supabase Storage | Signed URLs, client-side compression before upload |
| Scheduler | Supabase cron (pg_cron) or Vercel Cron | Runs the escalation job |
| Notifications | In-app + transactional email (e.g. Resend or Supabase's built-in email) | No SMS/WhatsApp — removes DLT registration and per-message cost entirely |
| Hosting | Vercel | Free tier is sufficient at ward scale |

---

## 7. Screens

### Public
1. **Home** — TVK-styled hero, two large actions: *file a complaint* / *track a complaint*
2. **File Complaint** — open form, no login/OTP: name, phone, ward (auto-detected, editable), category, description, 1–3 photos, optional location pin — submits directly
3. **Success** — large ticket number, expected resolution date
4. **Track** — by ticket number or phone; shows status timeline and proof photo when resolved
5. **Ward directory** — ward number, incharge name, contact number

### Ward Admin
6. **Login** — username + password
7. **Dashboard** — counters: புதியது / நடப்பில் / இன்று காலக்கெடு / தாமதம்
8. **Complaint list** — filter by status, category, date; overdue pinned top
9. **Complaint detail** — issue photos, map, citizen contact, update timeline, status actions, proof photo upload
10. **Profile**

### Super Admin
11. **Login** — username + password (+ optional TOTP 2FA)
12. **Overview** — all-ward totals, resolution rate, average resolution time
13. **Ward performance table** — received / resolved / overdue / avg time, sortable
14. **Escalation queue** — overdue complaints with incharge contact and call button
15. **Ward & admin management** — create, assign, disable, reset
16. **Reports** — date-range CSV / PDF export

---

## 8. Visual design specification

**Navbar language toggle — site-wide, not just the form**
Every page (public, ward admin, super admin) carries a persistent Tamil/English switch in the top navbar, matching the TVK site's placement (top right). It must:
- Default to Tamil
- Persist the choice (cookie or localStorage) across pages and visits
- Translate the entire UI — labels, buttons, statuses, categories, emails — not just the complaint form
- Use `next-intl` with two locale files (`ta.json`, `en.json`) so every screen in Section 7 is covered

**Colour tokens**

| Token | Value | Use |
|---|---|---|
| `primary` | `#A00000` | Header, primary buttons, active states |
| `primary-dark` | `#6E0000` | Hover, deep background bands |
| `accent` | `#E8B33A` | Highlights, badges, CTA underline |
| `surface` | `#FFFFFF` | Cards |
| `bg` | `#F7F4F0` | Page background |
| `danger` | `#D93025` | Overdue / escalation |
| `success` | `#1E8E3E` | Resolved |

**Typography**
- Tamil: **Mukta Malar** or **Noto Sans Tamil**
- English: a clean geometric sans (Inter / Plus Jakarta Sans)
- Match optical weight across both scripts — Tamil often needs one weight heavier to look equal.

**Layout patterns borrowed from the TVK site**
- Full-width image bands with a dark crimson overlay
- Four-up card rows: image on top, title, one-line caption
- Sticky top nav with language toggle at right
- Uppercase small-caps section labels above headings
- Generous vertical spacing; no cramped forms

**Mobile-first**: ward incharges and citizens will use budget Android phones on 4G. Target under 200 KB initial JS, retryable uploads, tap targets ≥ 44 px.

---

## 9. Build phases

| Phase | Work | Duration |
|---|---|---|
| **1** | Schema, Supabase project, RLS policies, three-role auth, design tokens. **Begin DLT/SMS registration.** | Week 1 |
| **2** | Public complaint form, OTP, ward auto-detect, photo compression + upload, ticket generation, track page | Week 2 |
| **3** | Ward admin dashboard, list, detail, status transitions, proof-photo enforcement | Week 3 |
| **4** | Escalation cron, notification service, SMS/WhatsApp integration, reminder templates | Week 4 |
| **5** | Super admin dashboard, ward performance, escalation queue, admin management, exports | Week 5 |
| **6** | TVK theming pass, Tamil copy review, accessibility, load test, pilot with one ward | Week 6 |

**Estimate:** 4–6 weeks solo; 2.5–3 weeks with two developers.

---

## 10. Non-functional requirements

**Security**
- RLS on every table; no service-role key ever reaches the browser
- Ward/super admin accounts: hashed passwords (bcrypt/argon2), session cookies, optional TOTP 2FA for super admin
- Public form has **no account and no verification step** — see Abuse control below for how spam is contained without OTP
- Signed, expiring URLs for photos — no public bucket
- Audit log immutable; soft-delete only

**Privacy**
- Citizen phone visible only to the assigned ward admin and super admin — never on the public track page
- Public tracking shows status and proof photo only, no personal data
- Publish a short Tamil/English privacy note stating what is collected, who sees it, and how long it is kept
- Retention: closed complaints archived after 12 months

**Abuse control (no OTP gate, so this carries more weight)**
- Rate limit by IP + browser fingerprint: e.g. 5 submissions per hour per IP
- CAPTCHA (e.g. Cloudflare Turnstile) on the submit button — invisible to real users, blocks bots
- Duplicate detection: same category + within 100 m + within 24h → flag as possible duplicate, ward admin can merge
- Profanity/spam filter on description with manual review queue
- Ward admin can mark a submission as spam/hoax, which excludes it from SLA metrics

**Reliability**
- Escalation job failures alert the super admin
- Notification delivery status stored; failed SMS retried twice
- Daily database backup (Supabase automatic on paid tier)

---

## 11. Running costs (ward scale, ~500 complaints/month)

| Item | Monthly |
|---|---|
| Vercel hosting | ₹0 (hobby) – ₹1,700 (pro) |
| Supabase | ₹0 (free) – ₹2,100 (pro, recommended for backups) |
| Transactional email (~1,000/month) | ₹0 (most providers' free tier covers this) |
| CAPTCHA (Cloudflare Turnstile) | ₹0 |
| Domain | ~₹100 amortised |
| **Total** | **₹100 – ₹3,900** |

---

## 12. Open decisions

1. Is the 48-hour clock calendar or working hours? *(Recommendation: calendar.)*
2. Who is the escalation contact above the super admin at level 3?
3. Should the public see ward-wise resolution statistics? *(Powerful for accountability, risky politically — decide deliberately.)*
4. Without OTP, is a CAPTCHA + IP rate limit enough, or do you want a lightweight math/image captcha specifically because target users are non-technical and Turnstile can occasionally friction older phones?
5. One ward (Arisipalayam) pilot first, or all Salem wards at once? *(Recommendation: pilot one ward for two weeks.)*
6. Who owns the party asset approval and the data-handling accountability?

---

## 13. Suggested next step

Pilot with Arisipalayam ward only. Two weeks of real complaints will expose the things no plan predicts — how people actually describe problems, whether ward incharges check their dashboard without SMS nudges (email/in-app only now), and whether 48 hours is realistic for each category. Tune the SLA per category from that data before expanding.
