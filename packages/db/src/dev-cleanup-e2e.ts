/**
 * Development helper: removes what the end-to-end test created for the demo
 * staff (leave, corrections, attendance, salary runs, holidays, documents,
 * notifications, extra kiosk logins). Demo staff and the real admin stay.
 *   tsx src/dev-cleanup-e2e.ts <ISO start time>
 * Refuses to run in production.
 */
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { hash } from "@node-rs/argon2";

const rootEnv = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
if (process.env.NODE_ENV === "production") throw new Error("Not in production");

const { db } = await import("./index.ts");
const since = new Date(process.argv[2] ?? "");
if (Number.isNaN(since.getTime())) throw new Error("Pass the test start time (ISO)");

const DEMO_PHONES = ["9000000001", "9000000002", "9000000003", "9000000004", "9000000005"];
try {
  const demo = (await db.user.findMany({ where: { phone: { in: DEMO_PHONES } }, select: { id: true } })).map((u) => u.id);
  const counts = {
    leaveRequests: (await db.leaveRequest.deleteMany({ where: { userId: { in: demo } } })).count,
    ledger: (await db.leaveLedgerEntry.deleteMany({ where: { userId: { in: demo }, kind: { in: ["LEAVE_TAKEN", "LEAVE_RETURNED", "ADJUSTMENT"] } } })).count,
    compOffs: (await db.compOff.deleteMany({ where: { userId: { in: demo } } })).count,
    corrections: (await db.correctionRequest.deleteMany({ where: { userId: { in: demo } } })).count,
    attendance: (await db.attendanceSession.deleteMany({ where: { userId: { in: demo } } })).count,
    salaryRuns: (await db.salaryRun.deleteMany({ where: { createdAt: { gte: since } } })).count,
    holidays: (await db.holiday.deleteMany({ where: { createdAt: { gte: since } } })).count,
    notifications: (await db.notification.deleteMany({ where: { createdAt: { gte: since } } })).count,
    kiosks: (await db.user.deleteMany({ where: { kind: "KIOSK", createdAt: { gte: since } } })).count,
    salaries: (await db.user.updateMany({ where: { id: { in: demo } }, data: { salaryPaise: null } })).count,
    // Back to the demo PIN 1234 (the seed makes it viewable again).
    pins: (await db.user.updateMany({ where: { id: { in: demo } }, data: { pinHash: await hash("1234"), pinEnc: null } })).count,
    qrTokens: (await db.loginQrToken.deleteMany({ where: { userId: { in: demo } } })).count,
  };
  const docs = await db.document.findMany({ where: { userId: { in: demo } } });
  const storage = process.env.STORAGE_DIR ?? path.resolve(import.meta.dirname, "../../../storage");
  for (const d of docs) await rm(path.join(storage, d.storageKey), { force: true });
  await db.document.deleteMany({ where: { userId: { in: demo } } });
  // Schedule rows saved by the test (same values as before) — keep the original only.
  const schedules = (await db.scheduleSettings.deleteMany({ where: { createdAt: { gte: since } } })).count;
  console.log({ ...counts, documents: docs.length, schedules });
} finally {
  await db.$disconnect();
}
