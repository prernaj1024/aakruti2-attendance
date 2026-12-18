import "server-only";
import { randomBytes } from "node:crypto";
import { hash } from "@node-rs/argon2";
import { clockToWorkDayMinutes, type Schedule, type ScheduleUpdateInput } from "@aakruti/core/attendance";
import type { KioskCredentials, KioskView } from "@aakruti/core/settings";
import { db } from "@aakruti/db";
import { dateColumn, scheduleFor, todayWorkDate } from "@aakruti/server";
import { revokeAllSessions } from "@/features/auth/server/service";
import { audit, workplaceIdOf } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";

export async function currentSchedule(adminId: string): Promise<Schedule> {
  return scheduleFor(await workplaceIdOf(adminId), todayWorkDate());
}

/**
 * New rules apply from today. Earlier days keep the rules they were judged by
 * (schedule rows are effective-dated), so past attendance never changes.
 */
export async function updateSchedule(adminId: string, input: ScheduleUpdateInput, ip: string | null): Promise<Schedule> {
  const workplaceId = await workplaceIdOf(adminId);
  const today = todayWorkDate();
  const before = await scheduleFor(workplaceId, today);
  const m = (hhmm: string) => clockToWorkDayMinutes(hhmm, before.dayCutoff);

  const ordered = [input.earliestCheckIn, input.shiftStart, input.halfDayLine, input.shiftEnd, input.autoCheckoutAt].map(m);
  if (ordered.some((v, i) => i > 0 && v < ordered[i - 1]!)) throw new AppError("schedule_order", 422);
  if (input.breaks.some((b) => m(b.end) <= m(b.start) || m(b.start) < m(input.shiftStart) || m(b.end) > m(input.shiftEnd))) {
    throw new AppError("schedule_breaks", 422);
  }
  const tiers = [...input.nightPayTiers].sort((a, b) => m(a.from) - m(b.from));
  if (tiers.some((t) => m(t.from) <= m(input.autoCheckoutAt))) throw new AppError("schedule_tiers", 422);

  const data = { ...input, nightPayTiers: tiers, nightStart: before.nightStart, dayCutoff: before.dayCutoff, weeklyOff: before.weeklyOff };
  await db.scheduleSettings.upsert({
    where: { workplaceId_effectiveFrom: { workplaceId, effectiveFrom: dateColumn(today) } },
    update: data,
    create: { ...data, workplaceId, effectiveFrom: dateColumn(today), createdById: adminId },
  });
  await audit({ actorId: adminId, action: "settings.schedule", entityType: "workplace", entityId: workplaceId, before, after: data, ipAddress: ip });
  return scheduleFor(workplaceId, today);
}

// ---------- Kiosk screens ----------

const newPassword = () => randomBytes(9).toString("base64url");

export async function listKiosks(adminId: string): Promise<KioskView[]> {
  const workplaceId = await workplaceIdOf(adminId);
  const now = new Date();
  const kiosks = await db.user.findMany({
    where: { workplaceId, kind: "KIOSK", status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      sessions: { where: { revokedAt: null, expiresAt: { gt: now } }, select: { lastSeenAt: true } },
    },
  });
  return kiosks.map((k) => ({
    id: k.id,
    name: k.name,
    email: k.email ?? "",
    activeSessions: k.sessions.length,
    lastSeenAt: k.sessions.map((s) => s.lastSeenAt).sort((a, b) => b.getTime() - a.getTime())[0]?.toISOString() ?? null,
  }));
}

/** A new entrance screen login. The password is shown once. */
export async function createKiosk(adminId: string, name: string, ip: string | null): Promise<KioskCredentials> {
  const workplaceId = await workplaceIdOf(adminId);
  const role = await db.role.findUniqueOrThrow({ where: { key: "kiosk" } });
  const count = await db.user.count({ where: { kind: "KIOSK" } });
  let email = `kiosk-${count + 1}@aakruti.local`;
  for (let n = count + 2; await db.user.findUnique({ where: { email } }); n++) email = `kiosk-${n}@aakruti.local`;
  const password = newPassword();
  const kiosk = await db.user.create({
    data: { kind: "KIOSK", name, email, passwordHash: await hash(password), workplaceId, roles: { create: { roleId: role.id } } },
  });
  await audit({ actorId: adminId, action: "kiosk.create", entityType: "user", entityId: kiosk.id, after: { name, email }, ipAddress: ip });
  return { id: kiosk.id, email, password };
}

async function findKiosk(adminId: string, id: string) {
  const workplaceId = await workplaceIdOf(adminId);
  const kiosk = await db.user.findFirst({ where: { id, workplaceId, kind: "KIOSK" } });
  if (!kiosk) throw new AppError("not_found", 404);
  return kiosk;
}

/** New password (shown once); the screen is signed out and must sign in again. */
export async function resetKiosk(adminId: string, id: string, ip: string | null): Promise<KioskCredentials> {
  const kiosk = await findKiosk(adminId, id);
  const password = newPassword();
  await db.user.update({ where: { id }, data: { passwordHash: await hash(password) } });
  await revokeAllSessions(id, "kiosk_reset", adminId, ip);
  await audit({ actorId: adminId, action: "kiosk.reset", entityType: "user", entityId: id, ipAddress: ip });
  return { id, email: kiosk.email ?? "", password };
}

export async function removeKiosk(adminId: string, id: string, ip: string | null) {
  await findKiosk(adminId, id);
  await db.user.update({ where: { id }, data: { status: "INACTIVE", deactivatedAt: new Date() } });
  await revokeAllSessions(id, "kiosk_removed", adminId, ip);
  await audit({ actorId: adminId, action: "kiosk.remove", entityType: "user", entityId: id, ipAddress: ip });
}
