# AAKRUTI

Attendance & staff management for AAKRUTI Jewel Creation.
Product plan: [PLAN.md](PLAN.md) · How it is built: [ARCHITECTURE.md](ARCHITECTURE.md) · Approved mockups: [design/mockups](design/mockups/README.md)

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

## Start the app (no commands needed)

Double-click **`start-aakruti.cmd`** in this folder. Two windows open — the app and the background jobs — and the browser opens http://localhost:3000/en/login. Keep both windows open while using the app; close them to stop it.

After changing code, rebuild first: `pnpm --filter @aakruti/web build`, then double-click the file again.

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
