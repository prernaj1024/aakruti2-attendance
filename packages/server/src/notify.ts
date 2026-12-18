/** In-app notifications. Text is translated when shown, so only the type and its values are stored. */
import type { NotificationType } from "@aakruti/core/notifications";
import { db } from "@aakruti/db";

export async function notify(
  userId: string,
  type: NotificationType,
  params: Record<string, string | number> = {},
  options: { href?: string; dedupeKey?: string } = {},
) {
  await db.notification.createMany({
    data: [{ userId, type, params, href: options.href ?? null, dedupeKey: options.dedupeKey ?? null }],
    skipDuplicates: true,
  });
}

/** Tell every admin of a workplace (e.g. a new leave request). */
export async function notifyAdmins(
  workplaceId: string,
  type: NotificationType,
  params: Record<string, string | number> = {},
  options: { href?: string; dedupeKey?: string } = {},
) {
  const admins = await db.user.findMany({
    where: { workplaceId, status: "ACTIVE", roles: { some: { role: { key: "admin" } } } },
    select: { id: true },
  });
  for (const a of admins) {
    await notify(a.id, type, params, { href: options.href, dedupeKey: options.dedupeKey ? `${options.dedupeKey}:${a.id}` : undefined });
  }
}
