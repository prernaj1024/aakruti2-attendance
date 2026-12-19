import "server-only";
import { db } from "@aakruti/db";
import { serverEnv } from "@/lib/server/env";
import { AppError } from "@/lib/server/errors";

/**
 * Registered-phone check. The first phone a staff member uses is approved
 * automatically; any other phone is recorded as PENDING and refused until an
 * admin approves it. Returns the approved device's id.
 */
export async function requireRegisteredDevice(userId: string, deviceKey: string, label: string | null): Promise<string> {
  // Many visitors share one demo account, each on their own phone or laptop.
  if (serverEnv.demoMode) {
    const device = await db.device.upsert({
      where: { userId_deviceKey: { userId, deviceKey } },
      update: { status: "APPROVED", lastUsedAt: new Date() },
      create: { userId, deviceKey, label, status: "APPROVED", approvedAt: new Date(), lastUsedAt: new Date() },
    });
    return device.id;
  }

  const devices = await db.device.findMany({ where: { userId }, select: { id: true, deviceKey: true, status: true } });

  const match = devices.find((d) => d.deviceKey === deviceKey);
  if (match?.status === "APPROVED") {
    await db.device.update({ where: { id: match.id }, data: { lastUsedAt: new Date() } });
    return match.id;
  }

  const hasApproved = devices.some((d) => d.status === "APPROVED");
  if (!hasApproved && !match) {
    const created = await db.device.create({
      data: { userId, deviceKey, label, status: "APPROVED", approvedAt: new Date(), lastUsedAt: new Date() },
    });
    await db.auditLog.create({
      data: { actorId: userId, action: "device.registered", entityType: "device", entityId: created.id, after: { label } },
    });
    return created.id;
  }

  if (!match) {
    await db.device.create({ data: { userId, deviceKey, label, status: "PENDING" } });
  }
  throw new AppError("phone_not_registered", 403, { pending: match?.status !== "REVOKED" });
}
