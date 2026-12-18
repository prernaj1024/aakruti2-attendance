# AAKRUTI — Architecture (v1)

Companion to [PLAN.md](PLAN.md) (what we build) — this file is **how** we build it.

**Status:** agreed direction, 26 Oct 2026. Hosting is deferred: v1 is developed and tested locally first.

---

## 1. Constraints that shape everything

1. **Web first, native mobile later.** The staff app will later become a native app (Expo / React Native). So:
   - business rules, validation, types, design tokens and translations must **not** live inside web-only code;
   - every feature must be reachable through a **versioned HTTP API** (`/api/v1`) that a mobile app can call — not only through web-only Server Actions.
2. **Reusable design system.** Screens are assembled from shared components; no one-off styling in pages.
3. **Grows beyond 20 staff** (see PLAN §11): pagination, search, branches, settings-as-data.
4. **Next.js App Router** for the web app.

---

## 2. Repository layout — a monorepo

One repository, several packages, managed with **pnpm workspaces + Turborepo**. Cheap to set up now; very expensive to split later when the native app arrives.

```
aakruti2/
├─ apps/
│  ├─ web/            Next.js (App Router): staff app, admin app, kiosk screen, /api/v1
│  ├─ worker/         Background jobs (auto check-out, absences, leave credits, comp-off expiry)
│  └─ mobile/         (later) Expo React Native staff app
├─ packages/
│  ├─ core/           Business rules in plain TypeScript — no React, no Next.js, no database
│  ├─ db/             Prisma schema, migrations, client, seed data
│  ├─ tokens/         Design tokens (colours, type, spacing, radii…) — shared by web and native
│  ├─ ui/             Web design-system components (React + Tailwind)
│  ├─ i18n/           English + Hindi message files — shared by web and native
│  └─ config/         Shared TypeScript, ESLint and Tailwind presets
├─ design/mockups/    Approved mockups (reference only)
├─ PLAN.md
└─ ARCHITECTURE.md
```

**What the future native app reuses:** `core`, `tokens`, `i18n`, the API types from `core`, and the whole `/api/v1` backend. It only needs its own screens and a native version of `ui` with the same component names and props.

---

## 3. The web app — App Router structure

```
apps/web/src/
├─ app/
│  ├─ [locale]/                    "en" | "hi" — every page exists in both languages
│  │  ├─ (auth)/
│  │  │  └─ login/                 staff login (phone + PIN / fingerprint), admin login (+ authenticator)
│  │  ├─ (staff)/                  staff layout: bottom navigation, mobile-first
│  │  │  ├─ home/                  check-in status, timer, night-shift toggle, month summary
│  │  │  ├─ check/                 scan flow: location → phone → QR → success
│  │  │  ├─ attendance/            calendar of own attendance, correction requests
│  │  │  ├─ leave/                 balances, apply, status
│  │  │  ├─ payslips/
│  │  │  └─ more/                  documents, language, profile
│  │  ├─ (admin)/admin/            admin layout: sidebar, desktop-first
│  │  │  ├─ page.tsx               Today board
│  │  │  ├─ attendance/            monthly grid, flags, corrections, manual entry
│  │  │  ├─ staff/  staff/[id]/    list, profile, phones, documents
│  │  │  ├─ leave/                 requests, leave types, allowances
│  │  │  ├─ night-shifts/          mark night shift, monthly report
│  │  │  ├─ salary/                monthly run, adjustments, lock, payslips, export
│  │  │  ├─ calendar/              festival holidays
│  │  │  ├─ settings/              workshop, kiosks, timings, rules
│  │  │  └─ activity/              activity log
│  │  └─ kiosk/                    entrance QR screen (kiosk device login)
│  ├─ api/v1/                      REST endpoints — used by the web app's client code AND the future mobile app
│  │  ├─ auth/  attendance/  leave/  staff/  night-shifts/  salary/  documents/  kiosk/  settings/
│  └─ dev/ui/                      design-system showcase (development only)
├─ features/                       one folder per feature, holding its screens' building blocks
│  ├─ attendance/  { components/, server/, hooks/ }
│  ├─ leave/  staff/  night-shift/  payroll/  documents/  settings/  audit/
├─ lib/                            auth, db access, storage, i18n setup, API client
└─ middleware.ts                   language detection, session check, role guard (staff / admin / kiosk)
```

- **Route groups** `(auth)`, `(staff)`, `(admin)` give each area its own layout without changing URLs.
- **`features/<name>/server/`** holds the services (e.g. `checkIn()`, `approveLeave()`): they check permissions, call `packages/core` rules, and read/write through `packages/db`.
- **One logic, two doors:** Server Components / Server Actions (web) and `/api/v1` route handlers (web client + future mobile) are both thin wrappers over the same services. Nothing important lives in a page or a route file.

---

## 4. Design system

### 4.1 Tokens (`packages/tokens`)
Plain TypeScript objects — no CSS — so both Tailwind (web) and React Native (later) read the same values.

| Group | Contents |
|---|---|
| Colour — brand | ivory background, white surface, deep brown text, gold primary, borders |
| Colour — semantic | `success` (on time), `warning` (late / flagged), `danger` (absent), `info` (on leave), `night` (night shift) — each with text + tint shades that pass contrast |
| Typography | English: Plus Jakarta Sans · Hindi: Noto Sans Devanagari · one type scale for both |
| Spacing | 4 px base scale |
| Radius, shadow, z-index, breakpoints, motion | shared scales |

Components use **semantic names** (`bg-surface`, `text-muted`, `status-danger`), never raw hex values, so the brand can change in one place.

### 4.2 Components (`packages/ui`)
Built on **Radix UI** primitives (keyboard and screen-reader support for free) in the shadcn/ui style, styled with Tailwind, variants with `class-variance-authority`.

| Layer | Components |
|---|---|
| **Primitives** | Button, IconButton, Input, PinInput, Textarea, Select, Checkbox, Switch, RadioGroup, Label, Badge, StatusPill, Avatar, Card, Divider, Spinner, Skeleton, Tooltip, Icon |
| **Overlays & feedback** | Dialog, Sheet (bottom sheet on phone), ConfirmDialog, Toast, Alert |
| **Composites** | FormField, PageHeader, StatCard, FilterChips, DataTable (search + pagination), Pagination, EmptyState, ProgressBar, Timeline, Calendar / DateRangePicker, LanguageSwitch, BottomNav, Sidebar, AttentionList |
| **Feature components** (in `apps/web/features`, not in `ui`) | CheckStatusCard, NightShiftToggle, MonthSummary, ScanChecklist, TodayBoard, LeaveBalanceCards, PayslipView… — assembled only from `ui` components |

### 4.3 Rules for every component
1. **No business logic and no data fetching** inside `packages/ui` — data comes in through props, actions go out through callbacks.
2. **No hard-coded text** — all labels come from props, so the same component works in English and Hindi.
3. **Variants, not copies** — one `Button` with `variant` (`primary | secondary | ghost | danger`) and `size`, never a second button component.
4. **Accessible by default** — real buttons/inputs/labels, focus rings, tap targets ≥ 44 px, status colour always paired with text.
5. **Same API on native later** — `Button`, `StatusPill`, `Card`… keep the same names and props in the future `ui-native`, so screens port over predictably.
6. **Showcased** — every component appears on the dev-only `/dev/ui` page in both languages before it is used in a screen.

---

## 5. Backend pieces

| Concern | Choice | Notes |
|---|---|---|
| Database | **PostgreSQL** | local PostgreSQL 18 for development (already installed) |
| ORM / migrations | **Prisma** | schema + versioned migrations in `packages/db` |
| Auth | **Own token service** (`jose` + `@node-rs/argon2`) | session-based access tokens + rotating refresh tokens — see §5.1; admin authenticator (TOTP) + backup codes; rate limiting |
| Authorisation | **RBAC from day one** | roles → permissions, checked on the server for every action — see §5.2 |
| Phone binding | **Passkeys (WebAuthn)** | fingerprint / face unlock on the registered phone; also works in native apps later |
| Validation | **Zod** | schemas in `packages/core`, used by forms, Server Actions and `/api/v1` alike |
| Jobs | **pg-boss** | Postgres-backed scheduled jobs in `apps/worker`: 6:00 pm reminder, 6:20 pm auto check-out, 2:00 am close, daily absences, monthly leave credit, comp-off expiry, 1 Jan reset |
| Files | **Storage interface** | local-disk driver for development; S3-compatible driver (e.g. R2) plugged in when hosting is chosen |
| Translations | **next-intl** | messages from `packages/i18n` |
| PDF / Excel | @react-pdf/renderer · ExcelJS | payslips, salary export |
| Install as app | Web manifest + service worker (Serwist) | until the native app exists |

### 5.1 Sessions, access tokens and refresh tokens

Every login creates a **session** (one per device) in the database. Two tokens belong to it:

| Token | What it is | Lifetime | Where it lives |
|---|---|---|---|
| **Access token** | Signed JWT: user id, session id, roles | **15 minutes** | Web: `httpOnly` cookie · Mobile (later): `Authorization: Bearer` header |
| **Refresh token** | Random 256-bit value; only its **SHA-256 hash** is stored | **30 days** for staff, **12 hours** for admin; renewed on use (sliding) | Web: `httpOnly` cookie (path `/`, so `proxy.ts` can renew an expired access token silently during page navigation) · Mobile: secure device storage |

- **Rotation:** each refresh issues a new refresh token and retires the old one.
- **Reuse detection:** if a retired refresh token is ever used again (stolen copy), the **whole session is revoked**.
- **Session-based:** every API call checks the signature **and** that the session is still active, so logout, "sign out everywhere", deactivating a staff member or changing their phone takes effect immediately, not after the token expires.
- **Admin:** password + authenticator code (TOTP) + backup codes. **Staff:** phone + PIN now; passkey (fingerprint / face) on the registered phone in Phase 1.
- Passwords and PINs hashed with **argon2id**. Login rate-limited per account and per IP (not IP alone — the workshop shares one Wi-Fi).
- Web cookies: `Secure`, `SameSite=Lax`, plus an Origin check on every state-changing request (CSRF protection).

Tables: `sessions` (user, device, user agent, IP, created, last seen, revoked at + reason) and `refresh_tokens` (session, token hash, expires, used at, replaced by).

### 5.2 Role-based access control (RBAC)

- **Permissions** are fine-grained keys, defined once in `packages/core` as a typed list and synced to the database, e.g.
  `attendance.check.self` · `attendance.read.own` · `attendance.read.any` · `attendance.correct.any` · `leave.apply.own` · `leave.approve.any` · `nightshift.toggle.own` · `nightshift.mark.any` · `staff.read.any` · `staff.manage` · `salary.read.own` · `salary.run` · `salary.lock` · `documents.read.own` · `documents.manage` · `settings.manage` · `roles.manage` · `audit.read` · `kiosk.display`
- **Roles** are collections of permissions, stored as data: `roles`, `permissions`, `role_permissions`, `user_roles`. A user can hold more than one role. `user_roles` carries an optional **workplace** so roles can be limited to one branch later.
- **System roles seeded on day one:** `admin` (everything), `staff` (own data + check-in), `kiosk` (show QR only). New roles (e.g. a supervisor who approves leave but cannot see salaries) are added later **without code changes**.
- **Checks live in the services**, never only in the UI: `authorize(ctx, 'leave.approve.any')`, or for own-vs-any data `authorize(ctx, 'attendance.read', { ownerId })`. Default is **deny**.
- The UI asks the same rules (`can('salary.run')`) only to hide buttons the user cannot use.
- Every permission-protected change is written to the activity log with who did it.

### Data rules
- Times stored in **UTC**, all rules computed in **Asia/Kolkata**, with the **2:00 am** work-day cut-off.
- Money stored in **paise** (integers).
- **Settings are effective-dated** — changing a rule never rewrites a past month; a locked salary month keeps a copy of the rules it used.
- A **daily summary** row per staff per day (present/absent, late, early, half day, night tier, Sunday) is recalculated when sessions, corrections or leave change; salary reads only those.
- **Activity log** written in the same transaction as every change.
- **Permissions checked on the server** for every action and API call.

---

## 6. Quality

- **Vitest** unit tests for `packages/core` — night-pay tiers, late/early marks, half days, comp-off, anti-clubbing, salary — these must be right.
- **Playwright** end-to-end tests for login, check-in/out, leave, salary run.
- TypeScript **strict** everywhere; ESLint + Prettier; checks run before every commit and in CI.

---

## 7. Local development

| Tool | Status on this laptop |
|---|---|
| Node.js 24 | installed |
| pnpm | to install (via Corepack or npm) |
| PostgreSQL 18 | installed and running; database `aakruti_local_db` on port 5432 (credentials only in `.env`, never committed) |
| Git + GitHub CLI | installed — repository set up later |
| Docker | not used |

Hosting (Railway or other) and production file storage are **decided later**, before launch. Nothing in this design ties us to one host.

---

## 8. Build order (matches PLAN §10)

0. **Foundation** — monorepo, tokens, design-system primitives + `/dev/ui`, database, sessions + access/refresh tokens, RBAC, i18n
1. **People** — staff, phones, workshop, kiosks, settings
2. **Attendance** ⭐ — kiosk QR, geofence, check-in/out, Today board, auto check-outs, corrections
3. **Leave & calendar** · 4. **Salary** · 5. **Polish** · 6. **Launch**

---

## 9. Still open

- GitHub account and repository name.
- Production domain / subdomain and hosting — before launch.
