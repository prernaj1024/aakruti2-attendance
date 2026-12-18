import "server-only";
import type { AuditListResponse } from "@aakruti/core/settings";
import { db, type Prisma } from "@aakruti/db";
import { paging, workplaceIdOf } from "@/lib/server/context";

const PAGE = 20;

/** Activity log for the admin's workshop: changes made by its people. */
export async function auditLog(adminId: string, params: { page: number; action: string; q: string }): Promise<AuditListResponse> {
  const workplaceId = await workplaceIdOf(adminId);
  const where: Prisma.AuditLogWhereInput = {
    AND: [
      { actor: { workplaceId } },
      params.action ? { action: { startsWith: `${params.action}.` } } : {},
      params.q ? { actor: { name: { contains: params.q, mode: "insensitive" } } } : {},
    ],
  };
  const total = await db.auditLog.count({ where });
  const { page, skip, take } = paging(total, params.page, PAGE);
  const [rows, actions] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip,
      take,
      include: { actor: { select: { id: true, name: true } } },
    }),
    db.auditLog.findMany({ where: { actor: { workplaceId } }, distinct: ["action"], select: { action: true }, orderBy: { action: "asc" } }),
  ]);

  // Name the person a change was about (staff id in entityId, or after.userId).
  const subjectOf = (r: (typeof rows)[number]) => {
    const after = (r.after ?? {}) as { userId?: string };
    return r.entityType === "user" ? r.entityId : (after.userId ?? null);
  };
  const ids = rows.map(subjectOf).filter((id): id is string => Boolean(id));
  const people = new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

  return {
    rows: rows.map((r) => {
      const subjectId = subjectOf(r);
      return {
        id: r.id,
        actor: r.actor,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        subject: subjectId ? (people.get(subjectId) ?? null) : null,
        before: r.before,
        after: r.after,
        ipAddress: r.ipAddress,
        createdAt: r.createdAt.toISOString(),
      };
    }),
    total,
    page,
    pageSize: PAGE,
    actions: [...new Set(actions.map((a) => a.action.split(".")[0]!))],
  };
}
