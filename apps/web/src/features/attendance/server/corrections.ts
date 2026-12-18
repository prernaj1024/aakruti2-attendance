import "server-only";
import {
  checkInFlags,
  checkOutFlags,
  checkOutInstantInWorkDay,
  instantInWorkDay,
  nightPayPaise,
  type CorrectionListResponse,
  type CorrectionRequestInput,
  type CorrectionView,
  type ManualEntryInput,
  type NightReportResponse,
  CORRECTION_WINDOW_DAYS,
} from "@aakruti/core/attendance";
import { monthEnd, monthStart, addDays } from "@aakruti/core/calendar";
import { db, type AttendanceSession, type CorrectionRequest, type Prisma } from "@aakruti/db";
import { dateColumn, dateString, notify, notifyAdmins, scheduleFor, todayWorkDate } from "@aakruti/server";
import { assertMonthOpen, audit, paging, staffOfWorkplace, workplaceIdOf } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";

/**
 * Sets a day's check-in / check-out to the given clock times and works the
 * flags and night pay out again, as if the person had scanned at those times.
 * `source` marks it as an admin entry; the old "auto check-out" flag goes away.
 * `waive` = marks the admin chose not to count (e.g. half day → full day);
 * left out, the day keeps the ones it already had.
 */
export async function writeDay(args: {
  userId: string;
  workplaceId: string;
  workDate: string;
  checkIn: string | null;
  checkOut: string | null;
  nightShift?: boolean;
  flag: "manual" | "corrected" | "imported";
  note: string;
  waive?: string[];
}): Promise<AttendanceSession> {
  const schedule = await scheduleFor(args.workplaceId, args.workDate);
  const at = (hhmm: string) => instantInWorkDay(args.workDate, hhmm, schedule.dayCutoff);
  const existing = await db.attendanceSession.findUnique({
    where: { userId_workDate: { userId: args.userId, workDate: dateColumn(args.workDate) } },
  });

  const checkInAt = args.checkIn ? at(args.checkIn) : existing?.checkInAt;
  if (!checkInAt) throw new AppError("check_in_required", 422);
  const checkOutAt = args.checkOut ? checkOutInstantInWorkDay(args.workDate, args.checkOut, schedule.dayCutoff) : (existing?.checkOutAt ?? null);
  if (checkOutAt && checkOutAt <= checkInAt) throw new AppError("invalid_range", 422);
  if (checkOutAt && checkOutAt > new Date()) throw new AppError("time_in_future", 422);

  const nightShift = args.nightShift ?? existing?.nightShift ?? false;
  const kept = (existing?.flags ?? []).filter((f) => f === "weak_gps" || f === "manual" || f === "corrected" || f === "imported");
  const waived = [...new Set(args.waive ?? existing?.waivedFlags ?? [])];
  const computed = [...checkInFlags(checkInAt, schedule), ...(checkOutAt ? checkOutFlags(checkOutAt, schedule) : [])].filter((f) => !waived.includes(f));
  const flags = [...new Set([...computed, ...kept, args.flag, ...(waived.length ? ["adjusted"] : [])])];
  // An admin-confirmed check-out counts as verified for night pay.
  const nightPay = checkOutAt ? nightPayPaise(checkOutAt, schedule, { nightShift, verified: true }) : 0;

  const data = {
    checkInAt,
    checkOutAt,
    checkOutSource: checkOutAt ? ("ADMIN" as const) : null,
    nightShift,
    nightShiftSetBy: nightShift ? (existing?.nightShiftSetBy ?? "ADMIN") : null,
    nightPayPaise: nightPay,
    flags,
    waivedFlags: waived,
    note: args.note,
  };
  if (existing) return db.attendanceSession.update({ where: { id: existing.id }, data });
  return db.attendanceSession.create({
    data: {
      ...data,
      userId: args.userId,
      workplaceId: args.workplaceId,
      workDate: dateColumn(args.workDate),
      checkInSource: "ADMIN",
    },
  });
}

// ---------- Staff: ask for a correction ----------

export async function requestCorrection(userId: string, input: CorrectionRequestInput) {
  const workplaceId = await workplaceIdOf(userId);
  if (input.workDate > todayWorkDate()) throw new AppError("time_in_future", 422);
  if (input.workDate < addDays(todayWorkDate(), -CORRECTION_WINDOW_DAYS))
    throw new AppError("correction_too_old", 422, { days: CORRECTION_WINDOW_DAYS });
  await assertMonthOpen(workplaceId, input.workDate);
  const pending = await db.correctionRequest.findFirst({
    where: { userId, workDate: dateColumn(input.workDate), status: "PENDING" },
  });
  if (pending) throw new AppError("already_requested", 409);
  const schedule = await scheduleFor(workplaceId, input.workDate);
  const created = await db.correctionRequest.create({
    data: {
      userId,
      workplaceId,
      workDate: dateColumn(input.workDate),
      requestedCheckIn: input.checkIn ? instantInWorkDay(input.workDate, input.checkIn, schedule.dayCutoff) : null,
      requestedCheckOut: input.checkOut ? checkOutInstantInWorkDay(input.workDate, input.checkOut, schedule.dayCutoff) : null,
      requestFullDay: input.fullDay ?? false,
      reason: input.reason,
    },
  });
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
  await notifyAdmins(workplaceId, "correction_requested", { name: user.name, date: input.workDate }, { href: "/admin/attendance?tab=corrections" });
  await audit({ actorId: userId, action: "correction.request", entityType: "correction", entityId: created.id, after: { ...input } });
  return { id: created.id };
}

async function toView(c: CorrectionRequest & { user: { id: string; name: string } }): Promise<CorrectionView> {
  const session = await db.attendanceSession.findUnique({
    where: { userId_workDate: { userId: c.userId, workDate: c.workDate } },
  });
  return {
    id: c.id,
    user: c.user,
    workDate: dateString(c.workDate),
    requestedCheckIn: c.requestedCheckIn?.toISOString() ?? null,
    requestedCheckOut: c.requestedCheckOut?.toISOString() ?? null,
    requestedFullDay: c.requestFullDay,
    current: session
      ? { checkInAt: session.checkInAt.toISOString(), checkOutAt: session.checkOutAt?.toISOString() ?? null, flags: session.flags }
      : null,
    reason: c.reason,
    status: c.status,
    decisionNote: c.decisionNote,
    createdAt: c.createdAt.toISOString(),
  };
}

export async function myCorrections(userId: string): Promise<CorrectionView[]> {
  const rows = await db.correctionRequest.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: { user: { select: { id: true, name: true } } },
  });
  return Promise.all(rows.map(toView));
}

export async function cancelCorrection(userId: string, id: string) {
  const res = await db.correctionRequest.updateMany({ where: { id, userId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (!res.count) throw new AppError("not_found", 404);
}

// ---------- Admin: review corrections, enter days by hand ----------

const PAGE = 10;

export async function listCorrections(
  adminId: string,
  params: { status: "PENDING" | "APPROVED" | "REJECTED"; page: number },
): Promise<CorrectionListResponse> {
  const workplaceId = await workplaceIdOf(adminId);
  const count = (status: "PENDING" | "APPROVED" | "REJECTED") => db.correctionRequest.count({ where: { workplaceId, status } });
  const [pending, approved, rejected] = await Promise.all([count("PENDING"), count("APPROVED"), count("REJECTED")]);
  const total = { PENDING: pending, APPROVED: approved, REJECTED: rejected }[params.status];
  const { page, skip, take } = paging(total, params.page, PAGE);
  const rows = await db.correctionRequest.findMany({
    where: { workplaceId, status: params.status },
    orderBy: params.status === "PENDING" ? { createdAt: "asc" } : { decidedAt: "desc" },
    skip,
    take,
    include: { user: { select: { id: true, name: true } } },
  });
  return { rows: await Promise.all(rows.map(toView)), total, page, pageSize: PAGE, counts: { pending, approved, rejected } };
}

export async function decideCorrection(adminId: string, id: string, approve: boolean, note: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  const c = await db.correctionRequest.findFirst({ where: { id, workplaceId, status: "PENDING" } });
  if (!c) throw new AppError("not_found", 404);
  const date = dateString(c.workDate);
  await assertMonthOpen(workplaceId, date);

  if (approve) {
    const existingWaived = (
      await db.attendanceSession.findUnique({ where: { userId_workDate: { userId: c.userId, workDate: c.workDate } }, select: { waivedFlags: true } })
    )?.waivedFlags;
    // Stored as instants; writeDay takes IST clock times.
    const clock = (d: Date | null) =>
      d ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(d) : null;
    await writeDay({
      userId: c.userId,
      workplaceId,
      workDate: date,
      checkIn: clock(c.requestedCheckIn),
      checkOut: clock(c.requestedCheckOut),
      flag: "corrected",
      note: `Correction: ${c.reason}`,
      // "Count as full day" asked and approved: the half-day mark is not counted.
      ...(c.requestFullDay ? { waive: [...new Set([...(existingWaived ?? []), "half_day"])] } : {}),
    });
  }
  await db.correctionRequest.update({
    where: { id },
    data: { status: approve ? "APPROVED" : "REJECTED", decidedById: adminId, decidedAt: new Date(), decisionNote: note || null },
  });
  await notify(c.userId, approve ? "correction_approved" : "correction_rejected", { date, note: note || "" }, { href: "/attendance" });
  await audit({
    actorId: adminId,
    action: approve ? "correction.approve" : "correction.reject",
    entityType: "correction",
    entityId: id,
    after: { userId: c.userId, date, note },
    ipAddress: ip,
  });
}

export async function manualEntry(adminId: string, input: ManualEntryInput, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  await staffOfWorkplace(workplaceId, input.userId);
  if (input.workDate > todayWorkDate()) throw new AppError("time_in_future", 422);
  await assertMonthOpen(workplaceId, input.workDate);
  const before = await db.attendanceSession.findUnique({
    where: { userId_workDate: { userId: input.userId, workDate: dateColumn(input.workDate) } },
  });
  const after = await writeDay({
    userId: input.userId,
    workplaceId,
    workDate: input.workDate,
    checkIn: input.checkIn,
    checkOut: input.checkOut || null,
    nightShift: input.nightShift,
    flag: "manual",
    note: input.reason,
    waive: input.waive ?? [],
  });
  const snap = (s: AttendanceSession | null): Prisma.InputJsonValue | undefined =>
    s ? { checkInAt: s.checkInAt.toISOString(), checkOutAt: s.checkOutAt?.toISOString() ?? null, flags: s.flags } : undefined;
  await audit({
    actorId: adminId,
    action: "attendance.manual_entry",
    entityType: "attendance_session",
    entityId: after.id,
    before: snap(before),
    after: { ...(snap(after) as object), userId: input.userId, reason: input.reason },
    ipAddress: ip,
  });
  return { id: after.id };
}

// ---------- Night shifts: monthly report and pay edits ----------

export async function nightReport(adminId: string, month: string): Promise<NightReportResponse> {
  const workplaceId = await workplaceIdOf(adminId);
  const [rows, run] = await Promise.all([
    db.attendanceSession.findMany({
      where: {
        workplaceId,
        nightShift: true,
        workDate: { gte: dateColumn(monthStart(month)), lte: dateColumn(monthEnd(month)) },
      },
      orderBy: [{ workDate: "desc" }, { checkInAt: "asc" }],
      include: { user: { select: { id: true, name: true } } },
    }),
    db.salaryRun.findUnique({ where: { workplaceId_month: { workplaceId, month } } }),
  ]);
  const view = rows.map((s) => ({
    sessionId: s.id,
    user: s.user,
    workDate: dateString(s.workDate),
    checkInAt: s.checkInAt.toISOString(),
    checkOutAt: s.checkOutAt?.toISOString() ?? null,
    checkOutSource: s.checkOutSource,
    setBy: s.nightShiftSetBy,
    nightPayPaise: s.nightPayPaise,
    note: s.nightPayNote,
    autoClosed: s.checkOutSource === "AUTO",
  }));
  return {
    month,
    locked: run?.status === "LOCKED",
    rows: view,
    totals: {
      nights: view.length,
      paidNights: view.filter((r) => r.nightPayPaise > 0).length,
      paise: view.reduce((sum, r) => sum + r.nightPayPaise, 0),
      needsReview: view.filter((r) => r.autoClosed && r.nightPayPaise === 0 && !r.note).length,
    },
  };
}

export async function editNightPay(adminId: string, sessionId: string, rupees: number, note: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  const s = await db.attendanceSession.findFirst({ where: { id: sessionId, workplaceId } });
  if (!s) throw new AppError("not_found", 404);
  await assertMonthOpen(workplaceId, dateString(s.workDate));
  await db.attendanceSession.update({
    where: { id: sessionId },
    data: { nightPayPaise: rupees * 100, nightPayNote: note, flags: { set: [...new Set([...s.flags, "night_pay_edited"])] } },
  });
  await audit({
    actorId: adminId,
    action: "night_pay.edit",
    entityType: "attendance_session",
    entityId: sessionId,
    before: { nightPayPaise: s.nightPayPaise },
    after: { nightPayPaise: rupees * 100, note, userId: s.userId },
    ipAddress: ip,
  });
}
