# AAKRUTI

Attendance & staff management for AAKRUTI Jewel Creation — a full-stack web app (English + Hindi) for a ~20-person workshop. It handles check-in with an anti-proxy QR, leave, night-shift pay and monthly salary with payslips.

**Live demo: [aakruti2-attendance.vercel.app](https://aakruti2-attendance.vercel.app)** — click "Try as Admin" or "Try as Staff", no password needed. The data is fictional and resets every night.

Product plan: [PLAN.md](PLAN.md) · How it is built: [ARCHITECTURE.md](ARCHITECTURE.md) · Approved mockups: [design/mockups](design/mockups/README.md)

## Screenshots

Sample data only — the people and numbers below are fictional.

**Staff (mobile-first)**

| Sign in | Home | My attendance | Leave |
|---|---|---|---|
| <img src="docs/screenshots/staff-login.png" width="200" alt="Staff sign-in screen" /> | <img src="docs/screenshots/staff-home.png" width="200" alt="Staff home with check-in" /> | <img src="docs/screenshots/staff-attendance.png" width="200" alt="Monthly attendance calendar" /> | <img src="docs/screenshots/staff-leave.png" width="200" alt="Leave balances and requests" /> |

**Admin**

| Staff | Salary |
|---|---|
| <img src="docs/screenshots/admin-staff.png" width="420" alt="Admin staff list" /> | <img src="docs/screenshots/admin-salary.png" width="420" alt="Monthly salary review" /> |

## Features

- **Anti-proxy check-in** — three checks must pass: workshop geofence, a rotating QR shown on an entrance kiosk, and one approved phone per staff member.
- **Attendance rules engine** — fixed shifts and breaks, late and early-leave marks, half days, auto check-out, night shifts and Sunday work.
- **Leave management** — casual, sick, comp-off and unpaid leave with monthly credits, half-day leave and an approval flow.
- **Salary and payslips** — daily rate from the monthly salary, automatic deductions and night pay, bonus / advance entries, month locking, payslip PDFs and Excel export.
- **Corrections and manual entries** — staff request fixes, admins approve, and every change is written to an audit log.
- **Roles and security** — role-based permissions checked on the server, argon2 password / PIN hashing, rotating refresh tokens with reuse detection, and an authenticator app (TOTP) with backup codes for admins.
- **Bilingual** — every screen in English and Hindi.
- **Background jobs** — auto check-out, daily absences, monthly leave credits and comp-off expiry.

> This is a working project built for a real workshop's rules; the screenshots use fictional sample data.

## Tech stack

| Area | Tools |
|---|---|
| Web app and API | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Database | PostgreSQL with Prisma |
| Auth | Own token service (`jose`, `@node-rs/argon2`), TOTP |
| Validation | Zod, shared between forms and the API |
| Background jobs | A small Node worker (`apps/worker`) that runs scheduled jobs against the database |
| QR / PDF / Excel | `qrcode`, `jsqr`, `pdf-lib`, ExcelJS |
| i18n | Shared English and Hindi message files (`packages/i18n`) |
| Tests | Vitest (attendance rules and salary calculations) |
| Monorepo | pnpm workspaces and Turborepo |

## Requirements

- Node.js 24+
- pnpm 10 (`npm install -g pnpm@10`)
- PostgreSQL running locally (no Docker needed)

## First-time setup

```bash
pnpm install
```

Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `AUTH_SECRET` and the first-admin values. `.env` is never committed.

```bash
pnpm db:migrate
pnpm db:seed
```

The seed creates the permissions, the system roles (`admin`, `staff`, `kiosk`), the workshop, the first admin (from `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `.env`) and — in development only — a demo staff member (phone `9000000001`, PIN `1234`).

## Start the app

```bash
pnpm dev                                  # web app at http://localhost:3000/en/login
pnpm --filter @aakruti/worker dev         # background jobs (second terminal)
```

For a production-style run: `pnpm --filter @aakruti/web build`, then `pnpm --filter @aakruti/web start`.

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm dev` | Run the web app at http://localhost:3000 |
| `pnpm typecheck` | Type-check every package |
| `pnpm db:migrate` | Apply / create database migrations |
| `pnpm db:seed` | Re-sync permissions and roles (safe to repeat) |
| `pnpm db:studio` | Browse the database |
| `pnpm --filter @aakruti/tokens build:css` | Regenerate the Tailwind theme after changing design tokens |

Design-system showcase (development only): http://localhost:3000/en/dev/ui · http://localhost:3000/hi/dev/ui

## Public demo (Vercel + Neon)

With `DEMO_MODE=true` the same app runs as a portfolio demo on **its own database**:

- The sign-in pages show **Try as Admin** and **Try as Staff** — one click, no password. The demo admin needs no authenticator.
- Test mode is on, so visitors check in with a button (no kiosk QR, no GPS), from any device.
- Things that could lock other visitors out or break the demo are refused with `demo_read_only`: authenticator and session changes, the demo accounts' PIN / phone / status, workshop and shift settings, test mode, kiosks, uploads and imports.
- `GET /api/v1/demo/reset` (Vercel Cron, 2:00 am IST, bearer `CRON_SECRET`) wipes visitors' changes and rebuilds fictional data around today's date: two finished months (the older one locked, so payslips exist), this month so far, a correction and a leave request waiting for the admin.

Deploy:

1. Create a free Postgres database on [Neon](https://neon.tech) and copy its **pooled** connection string.
2. From this folder, prepare that database once:
   ```powershell
   $env:DATABASE_URL="<neon connection string>"
   pnpm --filter @aakruti/db migrate:deploy
   pnpm db:seed
   ```
3. On [Vercel](https://vercel.com): **Add New → Project**, import this repo, set **Root Directory** to `apps/web` (framework: Next.js).
4. Environment variables: `DATABASE_URL` (Neon), `AUTH_SECRET` and `TOTP_ENC_KEY` (new random values — commands in `.env.example`), `APP_URL` (the Vercel URL), `TZ_BUSINESS=Asia/Kolkata`, `DEMO_MODE=true`, `CRON_SECRET` (any long random string).
5. Deploy. The first click on a demo button builds the demo data; after that the cron rebuilds it nightly.

## Layout

```
apps/web          Next.js App Router — pages, /api/v1, proxy.ts
packages/core     Business rules, RBAC permissions & roles, validation (shared with the future mobile app)
packages/db       Prisma schema, migrations, seed
packages/tokens   Design tokens (colours, type, spacing) — source of the Tailwind theme
packages/ui       Reusable web components
packages/i18n     English + Hindi messages
packages/config   Shared TypeScript config
```

## Sign-in screens

| Page | Who |
|---|---|
| `/en/login` (`/hi/login`) | Staff — phone number + PIN |
| `/en/admin/login` | Admin — email + password, then the 6-digit authenticator code (or a backup code) |
| `/en/admin/security` | Admin authenticator setup / status. **An admin without an authenticator is sent here on first sign-in and has no permissions until setup is finished.** |
| `/en/home` | Staff home (placeholder until Phase 2) |
| `/en/admin` | Admin home (placeholder until Phase 2) |

Signed-out visitors to `/home` or `/admin/*` are redirected to the right sign-in page.

## Auth API (v1)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/auth/login` | `{kind:"staff",phone,pin}` or `{kind:"admin",email,password,totpCode?|backupCode?}`. Web → httpOnly cookies; `X-Client: mobile` → tokens in body. Admins with an authenticator get `totp_required` until a code is sent |
| GET | `/api/v1/auth/totp` | Authenticator on/off, backup codes left |
| POST | `/api/v1/auth/totp/setup` | New secret + QR code (inactive until enabled) |
| POST | `/api/v1/auth/totp/enable` | `{code}` → turns it on, returns 10 one-time backup codes (shown once) |
| POST | `/api/v1/auth/totp/disable` | `{password, code}` |
| POST | `/api/v1/auth/refresh` | Rotates the refresh token; reusing an old one revokes the session |
| POST | `/api/v1/auth/logout` | Ends this device's session |
| GET | `/api/v1/auth/me` | User, roles, permissions |
| GET | `/api/v1/auth/sessions` | My signed-in devices |
| DELETE | `/api/v1/auth/sessions/:id` | Sign out a device (own, or anyone's with `sessions.manage`) |
| GET | `/api/v1/roles` | Roles and permissions — requires `roles.manage` |
