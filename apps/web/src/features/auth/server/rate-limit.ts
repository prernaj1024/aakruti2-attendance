import "server-only";
import { LOGIN_LIMITS } from "@aakruti/core/auth";
import { db } from "@aakruti/db";
import { AuthError } from "./errors";

/**
 * Blocks brute force per account AND per IP. The workshop shares one Wi-Fi,
 * so the per-IP limit is generous and one person's typos never lock out others.
 */
export async function assertNotLocked(identifier: string, ipAddress: string | null) {
  const since = new Date(Date.now() - LOGIN_LIMITS.windowMinutes * 60_000);

  const [accountFailures, ipFailures] = await Promise.all([
    db.loginAttempt.count({ where: { identifier, success: false, createdAt: { gte: since } } }),
    ipAddress
      ? db.loginAttempt.count({ where: { ipAddress, success: false, createdAt: { gte: since } } })
      : Promise.resolve(0),
  ]);

  if (accountFailures >= LOGIN_LIMITS.maxFailuresPerAccount || ipFailures >= LOGIN_LIMITS.maxFailuresPerIp) {
    throw new AuthError("account_locked", 429, { minutes: LOGIN_LIMITS.lockMinutes });
  }
}

export async function recordAttempt(identifier: string, ipAddress: string | null, success: boolean, reason?: string) {
  await db.loginAttempt.create({ data: { identifier, ipAddress, success, reason } });
}
