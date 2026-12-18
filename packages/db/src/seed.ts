/**
 * Idempotent seed: syncs permissions and system roles from packages/core,
 * creates the first workplace and — only if none exist — a first admin and a
 * demo staff member. Safe to run any number of times.
 *
 * Run: pnpm db:seed
 * First admin credentials come from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD
 * (falls back to printing a generated password once).
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { createCipheriv, randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { DEFAULT_SCHEDULE } from "@aakruti/core/attendance";
import { PERMISSIONS, SYSTEM_ROLES } from "@aakruti/core/rbac";

const rootEnv = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { db } = await import("./index.ts");

async function syncRbac() {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await db.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
  }
  // Remove permissions that no longer exist in code.
  await db.permission.deleteMany({ where: { key: { notIn: Object.keys(PERMISSIONS) } } });

  const perms = await db.permission.findMany();
  const idOf = new Map(perms.map((p) => [p.key, p.id]));

  for (const [key, role] of Object.entries(SYSTEM_ROLES)) {
    const saved = await db.role.upsert({
      where: { key },
      update: { name: role.name, description: role.description, isSystem: true },
      create: { key, name: role.name, description: role.description, isSystem: true },
    });
    // System roles always match code exactly.
    await db.rolePermission.deleteMany({ where: { roleId: saved.id } });
    await db.rolePermission.createMany({
      data: role.permissions.map((p) => ({ roleId: saved.id, permissionId: idOf.get(p)! })),
    });
  }
  console.log(`✔ ${perms.length} permissions, ${Object.keys(SYSTEM_ROLES).length} system roles`);
}

async function ensureWorkplace() {
  const existing = await db.workplace.findFirst();
  if (existing) return existing;
  const created = await db.workplace.create({ data: { name: "AAKRUTI Jewel Creation — Workshop" } });
  console.log(`✔ Workplace "${created.name}"`);
  return created;
}

async function ensureFirstAdmin(workplaceId: string) {
  const adminRole = await db.role.findUniqueOrThrow({ where: { key: "admin" } });
  const hasAdmin = await db.userRole.findFirst({ where: { roleId: adminRole.id } });
  if (hasAdmin) return;

  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@aakruti.local").toLowerCase();
  const generated = !process.env.SEED_ADMIN_PASSWORD;
  const password = process.env.SEED_ADMIN_PASSWORD ?? randomBytes(9).toString("base64url");

  await db.user.create({
    data: {
      name: "Owner",
      email,
      passwordHash: await hash(password),
      workplaceId,
      roles: { create: { roleId: adminRole.id } },
    },
  });
  console.log(`✔ First admin: ${email}`);
  if (generated) console.log(`  Temporary password (shown once, change it after first login): ${password}`);
}

/** Default leave types: CL 1/month (not joined to other leave), SL 2/month, comp-off, unpaid. */
async function ensureLeaveTypes(workplaceId: string) {
  if (await db.leaveType.count({ where: { workplaceId } })) return;
  await db.leaveType.createMany({
    data: [
      { workplaceId, code: "CL", name: "Casual leave", nameHi: "आकस्मिक अवकाश", monthlyCredit: 1, clubbingRestricted: true, sortOrder: 1 },
      { workplaceId, code: "SL", name: "Sick leave", nameHi: "बीमारी अवकाश", monthlyCredit: 2, sortOrder: 2 },
      { workplaceId, code: "COMP_OFF", name: "Comp-off", nameHi: "कम्प-ऑफ़", balanceKind: "COMP_OFF", sortOrder: 3 },
      { workplaceId, code: "UNPAID", name: "Unpaid leave", nameHi: "बिना वेतन अवकाश", balanceKind: "NONE", paid: false, sortOrder: 4 },
    ],
  });
  console.log("✔ Leave types: CL 1/month, SL 2/month, comp-off, unpaid");
}

async function ensureSchedule(workplaceId: string) {
  const exists = await db.scheduleSettings.findFirst({ where: { workplaceId } });
  if (exists) return;
  const { breaks, nightPayTiers, ...times } = DEFAULT_SCHEDULE;
  await db.scheduleSettings.create({
    data: { workplaceId, effectiveFrom: new Date("2026-01-01T00:00:00Z"), ...times, breaks, nightPayTiers },
  });
  console.log("✔ Default shift rules (9:00–6:00, auto check-out 6:20 pm, night tiers)");
}

/** The entrance tablet signs in with this account; it can only show the QR code. */
async function ensureKiosk(workplaceId: string) {
  const email = (process.env.SEED_KIOSK_EMAIL ?? "kiosk@aakruti.local").toLowerCase();
  const password = process.env.SEED_KIOSK_PASSWORD;
  if (!password) {
    console.log("• Kiosk not created: set SEED_KIOSK_PASSWORD in .env");
    return;
  }
  if (await db.user.findUnique({ where: { email } })) return;
  const kioskRole = await db.role.findUniqueOrThrow({ where: { key: "kiosk" } });
  await db.user.create({
    data: {
      kind: "KIOSK",
      name: "Entrance kiosk",
      email,
      passwordHash: await hash(password),
      workplaceId,
      roles: { create: { roleId: kioskRole.id } },
    },
  });
  console.log(`✔ Kiosk login: ${email} (password in .env)`);
}

/** Same format as the web app's encryptSecret (AES-256-GCM with TOTP_ENC_KEY), so admins can view the PIN. */
function encryptPin(pin: string): string | null {
  const raw = process.env.TOTP_ENC_KEY;
  if (!raw) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(raw, "base64"), iv);
  const data = Buffer.concat([cipher.update(pin, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(".");
}

const DEMO_STAFF = [
  { name: "Demo Staff", phone: "9000000001", designation: "Polisher" },
  { name: "Anil Sharma", phone: "9000000002", designation: "Setter" },
  { name: "Bhavna Kulkarni", phone: "9000000003", designation: "Polisher" },
  { name: "Chetan Rao", phone: "9000000004", designation: "Caster" },
  { name: "Divya Iyer", phone: "9000000005", designation: "Designer" },
];

async function ensureDemoStaff(workplaceId: string) {
  if (process.env.NODE_ENV === "production") return;
  const staffRole = await db.role.findUniqueOrThrow({ where: { key: "staff" } });
  let created = 0;
  for (const s of DEMO_STAFF) {
    const existing = await db.user.findUnique({ where: { phone: s.phone } });
    if (existing) {
      // Make the demo PIN viewable for admins if it is still the default one.
      if (!existing.pinEnc && existing.pinHash && (await verify(existing.pinHash, "1234").catch(() => false))) {
        await db.user.update({ where: { id: existing.id }, data: { pinEnc: encryptPin("1234") } });
      }
      continue;
    }
    await db.user.create({
      data: { ...s, pinHash: await hash("1234"), pinEnc: encryptPin("1234"), workplaceId, roles: { create: { roleId: staffRole.id } } },
    });
    created++;
  }
  if (created) console.log(`✔ ${created} demo staff (development only): phones 9000000001–05, PIN 1234`);
}

try {
  await syncRbac();
  const workplace = await ensureWorkplace();
  await ensureFirstAdmin(workplace.id);
  await ensureSchedule(workplace.id);
  await ensureLeaveTypes(workplace.id);
  await ensureKiosk(workplace.id);
  await ensureDemoStaff(workplace.id);
} finally {
  await db.$disconnect();
}
