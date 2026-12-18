import "server-only";
import { db, type Prisma } from "@aakruti/db";
import { AppError } from "./errors";

/** The workshop a signed-in user belongs to (admins see only their own workshop). */
export async function workplaceIdOf(userId: string): Promise<string> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { workplaceId: true } });
  if (!user.workplaceId) throw new AppError("not_assigned_to_workplace", 409);
  return user.workplaceId;
}

/** Every person with the staff role in a workshop. */
export const staffWhere = (workplaceId: string): Prisma.UserWhereInput => ({
  kind: "PERSON",
  workplaceId,
  roles: { some: { role: { key: "staff" } } },
});

/** A staff member of this workshop, or 404. */
export async function staffOfWorkplace(workplaceId: string, staffId: string) {
  const user = await db.user.findFirst({ where: { id: staffId, ...staffWhere(workplaceId) } });
  if (!user) throw new AppError("not_found", 404);
  return user;
}

/** Activity log entry (who changed what, old → new). */
export async function audit(entry: {
  actorId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ipAddress?: string | null;
}) {
  await db.auditLog.create({ data: { ...entry, ipAddress: entry.ipAddress ?? null } });
}

/** A locked salary month can't change: no corrections, leave decisions or night-pay edits for its dates. */
export async function assertMonthOpen(workplaceId: string, date: string) {
  const run = await db.salaryRun.findUnique({ where: { workplaceId_month: { workplaceId, month: date.slice(0, 7) } } });
  if (run?.status === "LOCKED") throw new AppError("month_locked", 409, { month: date.slice(0, 7) });
}

/** Page/page-size helper shared by list endpoints. */
export function paging(total: number, requested: number, pageSize: number) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requested || 1), pageCount);
  return { page, skip: (page - 1) * pageSize, take: pageSize };
}
