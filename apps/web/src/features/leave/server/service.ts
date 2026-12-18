import "server-only";
import { addDays } from "@aakruti/core/calendar";
import {
  clubbingConflict,
  leaveDayCount,
  overlaps,
  splitPaid,
  type DayContext,
  FESTIVALS,
  type HolidayListResponse,
  type HolidayView,
  type LeaveApplyInput,
  type LeaveBalance,
  type LeaveListResponse,
  type LeaveRequestView,
  type LeaveTypeView,
  type MyLeaveResponse,
} from "@aakruti/core/leave";
import { db, type LeaveRequest, type LeaveType, type Prisma } from "@aakruti/db";
import {
  applyCompOffs,
  applyLeaveCredits,
  dateColumn,
  dateString,
  ensureLeaveTypes,
  ensureNationalHolidays,
  notify,
  notifyAdmins,
  scheduleFor,
  todayWorkDate,
} from "@aakruti/server";
import { assertMonthOpen, audit, paging, staffOfWorkplace, workplaceIdOf } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";

/** Leave can be asked for up to this many days back (e.g. sick leave filed on return). */

export const typeView = (t: LeaveType): LeaveTypeView => ({
  id: t.id,
  code: t.code,
  name: t.name,
  nameHi: t.nameHi,
  balanceKind: t.balanceKind,
  monthlyCredit: t.monthlyCredit,
  carryForward: t.carryForward,
  paid: t.paid,
  clubbingRestricted: t.clubbingRestricted,
  clubbableWith: t.clubbableWith,
  active: t.active,
});

export async function leaveTypes(workplaceId: string, includeInactive = false) {
  await ensureLeaveTypes(workplaceId);
  return db.leaveType.findMany({
    where: { workplaceId, ...(includeInactive ? {} : { active: true }) },
    orderBy: { sortOrder: "asc" },
  });
}

async function dayContext(workplaceId: string, from: string, to: string): Promise<DayContext> {
  const [schedule, holidays] = await Promise.all([
    scheduleFor(workplaceId, from),
    db.holiday.findMany({ where: { workplaceId, date: { gte: dateColumn(addDays(from, -30)), lte: dateColumn(addDays(to, 30)) } } }),
  ]);
  return { weeklyOff: schedule.weeklyOff, holidays: new Set(holidays.map((h) => dateString(h.date))) };
}

/** Days available now for one type (null = no balance kept, e.g. unpaid). */
async function availableFor(userId: string, type: LeaveType): Promise<number | null> {
  if (type.balanceKind === "NONE") return null;
  if (type.balanceKind === "COMP_OFF") return db.compOff.count({ where: { userId, status: "AVAILABLE" } });
  const sum = await db.leaveLedgerEntry.aggregate({ where: { userId, leaveTypeId: type.id }, _sum: { days: true } });
  return Math.round((sum._sum.days ?? 0) * 2) / 2;
}

export async function balancesFor(userId: string, workplaceId: string): Promise<LeaveBalance[]> {
  const now = new Date();
  await Promise.all([applyLeaveCredits(now, userId), applyCompOffs(now, userId)]);
  const types = await leaveTypes(workplaceId);
  const pending = await db.leaveRequest.groupBy({
    by: ["leaveTypeId"],
    where: { userId, status: "PENDING" },
    _sum: { days: true },
  });
  const compOffs = await db.compOff.findMany({ where: { userId, status: "AVAILABLE" }, orderBy: { expiresOn: "asc" } });
  return Promise.all(
    types.map(async (t) => ({
      type: typeView(t),
      available: await availableFor(userId, t),
      pending: pending.find((p) => p.leaveTypeId === t.id)?._sum.days ?? 0,
      ...(t.balanceKind === "COMP_OFF" ? { expiries: compOffs.map((c) => dateString(c.expiresOn)) } : {}),
    })),
  );
}

type RequestWithRelations = LeaveRequest & { leaveType: LeaveType; user: { id: string; name: string } };

const requestView = (r: RequestWithRelations): LeaveRequestView => ({
  id: r.id,
  user: r.user,
  type: { id: r.leaveType.id, code: r.leaveType.code, name: r.leaveType.name, nameHi: r.leaveType.nameHi },
  startDate: dateString(r.startDate),
  endDate: dateString(r.endDate),
  halfDay: r.halfDay,
  days: r.days,
  paidDays: r.paidDays,
  unpaidDays: r.unpaidDays,
  reason: r.reason,
  status: r.status,
  decisionNote: r.decisionNote,
  decidedAt: r.decidedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
});

const withRelations = { leaveType: true, user: { select: { id: true, name: true } } } as const;

// ---------- Staff ----------

export async function myLeave(userId: string): Promise<MyLeaveResponse> {
  const workplaceId = await workplaceIdOf(userId);
  const today = todayWorkDate();
  const [balances, requests, holidays] = await Promise.all([
    balancesFor(userId, workplaceId),
    db.leaveRequest.findMany({ where: { userId }, orderBy: { startDate: "desc" }, take: 30, include: withRelations }),
    db.holiday.findMany({
      where: { workplaceId, date: { gte: dateColumn(today), lte: dateColumn(`${today.slice(0, 4)}-12-31`) } },
      orderBy: { date: "asc" },
    }),
  ]);
  return {
    balances,
    requests: requests.map(requestView),
    holidays: holidays.map((h) => ({ date: dateString(h.date), name: h.name })),
  };
}

export async function applyLeave(userId: string, input: LeaveApplyInput) {
  const workplaceId = await workplaceIdOf(userId);
  const type = await db.leaveType.findFirst({ where: { id: input.leaveTypeId, workplaceId, active: true } });
  if (!type) throw new AppError("not_found", 404);
  const today = todayWorkDate();
  if (input.startDate < today) throw new AppError("leave_past", 422);
  await assertMonthOpen(workplaceId, input.startDate);
  await assertMonthOpen(workplaceId, input.endDate);
  if (type.balanceKind === "COMP_OFF" && input.halfDay) throw new AppError("comp_off_full_days", 422);

  const ctx = await dayContext(workplaceId, input.startDate, input.endDate);
  const days = leaveDayCount(input.startDate, input.endDate, input.halfDay ?? null, ctx);
  if (days === 0) throw new AppError("no_working_days", 422);

  const mine = await db.leaveRequest.findMany({
    where: {
      userId,
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: dateColumn(addDays(input.endDate, 30)) },
      endDate: { gte: dateColumn(addDays(input.startDate, -30)) },
    },
    include: { leaveType: true },
  });
  const span = { start: input.startDate, end: input.endDate };
  const spans = mine.map((r) => ({ start: dateString(r.startDate), end: dateString(r.endDate), type: r.leaveType, halfDay: r.halfDay }));
  // Two half days on the same date (first + second half) may coexist.
  if (spans.some((s) => overlaps(span, s) && !(input.halfDay && s.halfDay && s.halfDay !== input.halfDay))) {
    throw new AppError("leave_overlap", 409);
  }
  const conflict = clubbingConflict({ ...span, type }, spans, ctx);
  if (conflict) throw new AppError("leave_clubbing", 422, { type: type.name, other: conflict.type.name });

  const created = await db.leaveRequest.create({
    data: {
      userId,
      workplaceId,
      leaveTypeId: type.id,
      startDate: dateColumn(input.startDate),
      endDate: dateColumn(input.endDate),
      halfDay: input.halfDay ?? null,
      days,
      reason: input.reason || null,
    },
  });
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
  await notifyAdmins(workplaceId, "leave_requested", { name: user.name, type: type.name, days }, { href: "/admin/leave" });
  await audit({ actorId: userId, action: "leave.apply", entityType: "leave_request", entityId: created.id, after: { ...input, days } });

  const available = await availableFor(userId, type);
  return { id: created.id, days, estimate: type.paid ? splitPaid(days, available ?? days) : { paidDays: 0, unpaidDays: days } };
}

export async function cancelLeave(userId: string, id: string) {
  const res = await db.leaveRequest.updateMany({ where: { id, userId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (!res.count) throw new AppError("not_found", 404);
  await audit({ actorId: userId, action: "leave.cancel", entityType: "leave_request", entityId: id });
}

// ---------- Admin ----------

const PAGE = 10;

export async function listLeave(
  adminId: string,
  params: { status: "PENDING" | "APPROVED" | "REJECTED"; page: number },
): Promise<LeaveListResponse> {
  const workplaceId = await workplaceIdOf(adminId);
  const count = (status: "PENDING" | "APPROVED" | "REJECTED") => db.leaveRequest.count({ where: { workplaceId, status } });
  const [pending, approved, rejected] = await Promise.all([count("PENDING"), count("APPROVED"), count("REJECTED")]);
  const total = { PENDING: pending, APPROVED: approved, REJECTED: rejected }[params.status];
  const { page, skip, take } = paging(total, params.page, PAGE);
  const rows = await db.leaveRequest.findMany({
    where: { workplaceId, status: params.status },
    orderBy: params.status === "PENDING" ? { startDate: "asc" } : { decidedAt: "desc" },
    skip,
    take,
    include: withRelations,
  });
  const views = await Promise.all(
    rows.map(async (r) => ({
      ...requestView(r),
      available: params.status === "PENDING" ? await availableFor(r.userId, r.leaveType) : undefined,
    })),
  );
  return { rows: views, total, page, pageSize: PAGE, counts: { pending, approved, rejected } };
}

export async function decideLeave(adminId: string, id: string, approve: boolean, note: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  const r = await db.leaveRequest.findFirst({ where: { id, workplaceId, status: "PENDING" }, include: { leaveType: true } });
  if (!r) throw new AppError("not_found", 404);
  await assertMonthOpen(workplaceId, dateString(r.startDate));
  await assertMonthOpen(workplaceId, dateString(r.endDate));

  let split = { paidDays: 0, unpaidDays: 0 };
  const ops: Prisma.PrismaPromise<unknown>[] = [];
  if (approve) {
    await applyCompOffs(new Date(), r.userId);
    const available = await availableFor(r.userId, r.leaveType);
    split = !r.leaveType.paid ? { paidDays: 0, unpaidDays: r.days } : available === null ? { paidDays: r.days, unpaidDays: 0 } : splitPaid(r.days, available);
    if (r.leaveType.balanceKind === "LEDGER" && split.paidDays > 0) {
      ops.push(
        db.leaveLedgerEntry.create({
          data: { userId: r.userId, leaveTypeId: r.leaveTypeId, kind: "LEAVE_TAKEN", days: -split.paidDays, requestId: r.id, createdById: adminId },
        }),
      );
    }
    if (r.leaveType.balanceKind === "COMP_OFF" && split.paidDays > 0) {
      const use = await db.compOff.findMany({
        where: { userId: r.userId, status: "AVAILABLE" },
        orderBy: { expiresOn: "asc" },
        take: Math.floor(split.paidDays),
      });
      ops.push(db.compOff.updateMany({ where: { id: { in: use.map((c) => c.id) } }, data: { status: "USED", requestId: r.id } }));
    }
  }
  ops.push(
    db.leaveRequest.update({
      where: { id },
      data: {
        status: approve ? "APPROVED" : "REJECTED",
        ...split,
        decidedById: adminId,
        decidedAt: new Date(),
        decisionNote: note || null,
      },
    }),
  );
  await db.$transaction(ops);
  await notify(
    r.userId,
    approve ? "leave_approved" : "leave_rejected",
    { type: r.leaveType.name, from: dateString(r.startDate), to: dateString(r.endDate), unpaid: split.unpaidDays, note: note || "" },
    { href: "/leave" },
  );
  await audit({
    actorId: adminId,
    action: approve ? "leave.approve" : "leave.reject",
    entityType: "leave_request",
    entityId: id,
    after: { userId: r.userId, ...split, note },
    ipAddress: ip,
  });
}

/** Admin withdraws an approved leave: balance (or comp-off days) go back. */
export async function revokeLeave(adminId: string, id: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  const r = await db.leaveRequest.findFirst({ where: { id, workplaceId, status: "APPROVED" }, include: { leaveType: true } });
  if (!r) throw new AppError("not_found", 404);
  await assertMonthOpen(workplaceId, dateString(r.startDate));
  await assertMonthOpen(workplaceId, dateString(r.endDate));
  const today = todayWorkDate();
  await db.$transaction([
    ...(r.leaveType.balanceKind === "LEDGER" && r.paidDays > 0
      ? [db.leaveLedgerEntry.create({ data: { userId: r.userId, leaveTypeId: r.leaveTypeId, kind: "LEAVE_RETURNED", days: r.paidDays, requestId: r.id, createdById: adminId } })]
      : []),
    db.compOff.updateMany({ where: { requestId: r.id, expiresOn: { gte: dateColumn(today) } }, data: { status: "AVAILABLE", requestId: null } }),
    db.compOff.updateMany({ where: { requestId: r.id }, data: { status: "LAPSED" } }),
    db.leaveRequest.update({ where: { id }, data: { status: "CANCELLED", decidedById: adminId, decidedAt: new Date() } }),
  ]);
  await audit({ actorId: adminId, action: "leave.revoke", entityType: "leave_request", entityId: id, after: { userId: r.userId }, ipAddress: ip });
}

export async function staffBalances(adminId: string, staffId: string) {
  const workplaceId = await workplaceIdOf(adminId);
  await staffOfWorkplace(workplaceId, staffId);
  return balancesFor(staffId, workplaceId);
}

/** Per-staff allowance change: an adjustment entry in the ledger (+ or −), with a note. */
export async function adjustBalance(
  adminId: string,
  staffId: string,
  input: { leaveTypeId: string; days: number; note: string },
  ip: string | null,
) {
  const workplaceId = await workplaceIdOf(adminId);
  await staffOfWorkplace(workplaceId, staffId);
  const type = await db.leaveType.findFirst({ where: { id: input.leaveTypeId, workplaceId, balanceKind: "LEDGER" } });
  if (!type) throw new AppError("not_found", 404);
  await db.leaveLedgerEntry.create({
    data: { userId: staffId, leaveTypeId: type.id, kind: "ADJUSTMENT", days: input.days, note: input.note, createdById: adminId },
  });
  await audit({ actorId: adminId, action: "leave.adjust", entityType: "user", entityId: staffId, after: { type: type.code, ...input }, ipAddress: ip });
}

export async function updateLeaveType(
  adminId: string,
  id: string,
  input: Partial<Pick<LeaveType, "name" | "nameHi" | "monthlyCredit" | "carryForward" | "clubbingRestricted" | "clubbableWith" | "active">>,
  ip: string | null,
) {
  const workplaceId = await workplaceIdOf(adminId);
  const before = await db.leaveType.findFirst({ where: { id, workplaceId } });
  if (!before) throw new AppError("not_found", 404);
  const after = await db.leaveType.update({
    where: { id },
    data: {
      ...input,
      ...(input.nameHi !== undefined ? { nameHi: input.nameHi || null } : {}),
      // Only ledger types get monthly credits.
      ...(before.balanceKind !== "LEDGER" ? { monthlyCredit: 0 } : {}),
    },
  });
  await audit({ actorId: adminId, action: "leave_type.update", entityType: "leave_type", entityId: id, before: typeView(before), after: typeView(after), ipAddress: ip });
  return typeView(after);
}

// ---------- Holidays ----------

export async function listHolidays(userId: string, year: string): Promise<HolidayListResponse> {
  const workplaceId = await workplaceIdOf(userId);
  if (Number(year) >= Number(todayWorkDate().slice(0, 4)) - 1) await ensureNationalHolidays([year], workplaceId);
  const rows = await db.holiday.findMany({
    where: { workplaceId, date: { gte: dateColumn(`${year}-01-01`), lte: dateColumn(`${year}-12-31`) } },
    orderBy: { date: "asc" },
  });
  const holidays = rows.map<HolidayView>((h) => ({ id: h.id, date: dateString(h.date), name: h.name, kind: h.kind === "NATIONAL" ? "NATIONAL" : "FESTIVAL" }));
  const taken = new Set(holidays.map((h) => h.date));
  return {
    rows: holidays,
    festivals: (FESTIVALS[year] ?? []).map((f) => ({ date: f.date, name: f.name, nameHi: f.nameHi, moon: Boolean(f.moon), isHoliday: taken.has(f.date) })),
  };
}

export async function addHoliday(adminId: string, input: { date: string; name: string }, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  await assertMonthOpen(workplaceId, input.date);
  const exists = await db.holiday.findUnique({ where: { workplaceId_date: { workplaceId, date: dateColumn(input.date) } } });
  if (exists) throw new AppError("holiday_exists", 409);
  const h = await db.holiday.create({ data: { workplaceId, date: dateColumn(input.date), name: input.name } });
  await audit({ actorId: adminId, action: "holiday.add", entityType: "holiday", entityId: h.id, after: input, ipAddress: ip });
  return { id: h.id, date: input.date, name: input.name, kind: "FESTIVAL" as const };
}

/** Makes every listed festival of the year a paid holiday (dates already taken are skipped). */
export async function addAllFestivals(adminId: string, year: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  const runs = await db.salaryRun.findMany({ where: { workplaceId, status: "LOCKED", month: { startsWith: `${year}-` } }, select: { month: true } });
  const locked = new Set(runs.map((r) => r.month));
  const festivals = (FESTIVALS[year] ?? []).filter((f) => !locked.has(f.date.slice(0, 7)));
  const res = await db.holiday.createMany({
    data: festivals.map((f) => ({ workplaceId, date: dateColumn(f.date), name: f.name, kind: "FESTIVAL" })),
    skipDuplicates: true,
  });
  await audit({ actorId: adminId, action: "holiday.add_festivals", entityType: "workplace", entityId: workplaceId, after: { year, added: res.count }, ipAddress: ip });
  return { added: res.count };
}

export async function deleteHoliday(adminId: string, id: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  const h = await db.holiday.findFirst({ where: { id, workplaceId } });
  if (!h) throw new AppError("not_found", 404);
  if (h.kind === "NATIONAL") throw new AppError("holiday_national", 409);
  await assertMonthOpen(workplaceId, dateString(h.date));
  await db.holiday.delete({ where: { id } });
  await audit({ actorId: adminId, action: "holiday.delete", entityType: "holiday", entityId: id, before: { date: dateString(h.date), name: h.name }, ipAddress: ip });
}
