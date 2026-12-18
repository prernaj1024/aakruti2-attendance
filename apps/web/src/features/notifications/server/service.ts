import "server-only";
import type { NotificationListResponse, NotificationType } from "@aakruti/core/notifications";
import { db } from "@aakruti/db";

export async function listNotifications(userId: string): Promise<NotificationListResponse> {
  const [rows, unread] = await Promise.all([
    db.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.notification.count({ where: { userId, readAt: null } }),
  ]);
  return {
    unread,
    rows: rows.map((n) => ({
      id: n.id,
      type: n.type as NotificationType,
      params: n.params as Record<string, string | number>,
      href: n.href,
      read: n.readAt !== null,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}

export async function unreadCount(userId: string) {
  return db.notification.count({ where: { userId, readAt: null } });
}

/** Mark one (or all, with no id) as read. */
export async function markRead(userId: string, id?: string) {
  await db.notification.updateMany({ where: { userId, readAt: null, ...(id ? { id } : {}) }, data: { readAt: new Date() } });
}
