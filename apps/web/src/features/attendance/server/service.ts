import "server-only";
import {
  canCheckInAt,
  canToggleNightShift,
  checkGeofence,
  checkInFlags,
  checkOutFlags,
  DEFAULT_SCHEDULE,
  fullShiftMinutes,
  isWeeklyOff,
  nightPayPaise,
  workDate as workDateOfInstant,
  workedMinutes,
  type BoardResponse,
  type BoardStatus,
  type CheckRequest,
  type CheckResponse,
  type KioskQrResponse,
  type SessionView,
  type TodayResponse,
} from "@aakruti/core/attendance";
import { db, type AttendanceSession } from "@aakruti/db";
import { applyAutoCheckouts, dateColumn, dateString, markedByAdmin, scheduleFor } from "@aakruti/server";
import { AppError } from "@/lib/server/errors";
import { requireRegisteredDevice } from "./devices";
import { kioskPayload, QR_PERIOD_SECONDS, verifyKioskPayload } from "./kiosk-qr";

/** Today's work date and schedule for a workplace (the cut-off itself comes from the schedule). */
async function currentDay(workplaceId: string, now: Date) {
  const provisional = workDateOfInstant(now, DEFAULT_SCHEDULE);
  const schedule = await scheduleFor(workplaceId, provisional);
  return { schedule, date: workDateOfInstant(now, schedule) };
}

async function workplaceOf(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, workplaceId: true, workplace: true },
  });
  if (!user.workplace) throw new AppError("not_assigned_to_workplace", 409);
  return { user, workplace: user.workplace };
}

async function toView(s: AttendanceSession): Promise<SessionView> {
  const date = dateString(s.workDate);
  const schedule = await scheduleFor(s.workplaceId, date);
  return {
    id: s.id,
    workDate: date,
    checkInAt: s.checkInAt.toISOString(),
    checkOutAt: s.checkOutAt?.toISOString() ?? null,
    nightShift: s.nightShift,
    nightPayPaise: s.nightPayPaise,
    flags: s.flags,
    workedMinutes: workedMinutes(s.checkInAt, s.checkOutAt ?? new Date(), schedule),
  };
}

/** Scan at the kiosk: checks in, or checks out if already in. */
export async function checkInOrOut(
  userId: string,
  req: CheckRequest,
  ctx: { userAgent: string | null; ipAddress: string | null },
): Promise<CheckResponse> {
  const now = new Date();
  const { workplace } = await workplaceOf(userId);

  // 1. The QR must be a fresh code from THIS workshop's kiosk.
  const qr = verifyKioskPayload(req.qr, now.getTime());
  if (!qr.ok) throw new AppError(qr.reason, 400);
  if (qr.workplaceId !== workplace.id) throw new AppError("invalid_qr", 400);

  // 2. The phone must be inside the workshop circle (skipped in test mode — those sessions are flagged).
  const geo = workplace.testMode
    ? { ok: true as const, distance: undefined, weak: false }
    : checkGeofence(
        { lat: req.lat, lng: req.lng, accuracy: req.accuracy },
        { lat: workplace.latitude, lng: workplace.longitude, radius: workplace.radiusMeters, maxAccuracy: workplace.maxGpsAccuracyMeters },
      );
  if (!geo.ok) {
    const code = geo.reason === "outside" ? "outside_geofence" : geo.reason === "inaccurate" ? "gps_inaccurate" : "no_location_set";
    throw new AppError(code, 422, geo.distance !== undefined ? { meters: Math.round(geo.distance) } : undefined);
  }

  // 3. The phone must be the staff member's registered phone.
  const deviceId = await requireRegisteredDevice(userId, req.deviceKey, ctx.userAgent?.slice(0, 120) ?? null);

  await applyAutoCheckouts({ userId }, now);
  const { schedule, date } = await currentDay(workplace.id, now);
  const existing = await db.attendanceSession.findUnique({ where: { userId_workDate: { userId, workDate: dateColumn(date) } } });

  const where = { lat: req.lat, lng: req.lng, accuracy: req.accuracy, distance: geo.distance };

  if (!existing) {
    if (!canCheckInAt(now, schedule)) throw new AppError("too_early", 409, { opensAt: schedule.earliestCheckIn });
    const flags = [...checkInFlags(now, schedule), ...(geo.weak ? ["weak_gps"] : []), ...(workplace.testMode ? ["test_mode"] : [])];
    const created = await db.attendanceSession.create({
      data: {
        userId,
        workplaceId: workplace.id,
        workDate: dateColumn(date),
        checkInAt: now,
        checkInSource: "STAFF",
        checkInLat: where.lat,
        checkInLng: where.lng,
        checkInAccuracy: where.accuracy,
        checkInDistance: where.distance,
        checkInDeviceId: deviceId,
        checkInQrWindow: qr.window,
        flags,
      },
    });
    await db.auditLog.create({
      data: { actorId: userId, action: "attendance.check_in", entityType: "attendance_session", entityId: created.id, ipAddress: ctx.ipAddress },
    });
    return { action: "check_in", session: await toView(created) };
  }

  if (existing.checkOutAt) throw new AppError("already_checked_out", 409);
  // Staff write what they worked on before they can check out.
  const note = await db.workNote.findUnique({ where: { userId_workDate: { userId, workDate: dateColumn(date) } }, select: { id: true } });
  if (!note) throw new AppError("work_note_required", 422);
  // The same 30-second code can't be used for both check-in and check-out.
  if (existing.checkInQrWindow === qr.window) throw new AppError("qr_reused", 409);

  const flags = [
    ...new Set([...existing.flags, ...checkOutFlags(now, schedule), ...(geo.weak ? ["weak_gps"] : []), ...(workplace.testMode ? ["test_mode"] : [])]),
  ].filter((f) => !existing.waivedFlags.includes(f)); // marks the admin waived stay waived
  const updated = await db.attendanceSession.update({
    where: { id: existing.id },
    data: {
      checkOutAt: now,
      checkOutSource: "STAFF",
      checkOutLat: where.lat,
      checkOutLng: where.lng,
      checkOutAccuracy: where.accuracy,
      checkOutDistance: where.distance,
      checkOutDeviceId: deviceId,
      checkOutQrWindow: qr.window,
      nightPayPaise: nightPayPaise(now, schedule, { nightShift: existing.nightShift, verified: true }),
      flags,
    },
  });
  await db.auditLog.create({
    data: { actorId: userId, action: "attendance.check_out", entityType: "attendance_session", entityId: updated.id, ipAddress: ctx.ipAddress },
  });
  return { action: "check_out", session: await toView(updated) };
}

/** Staff switches "Working tonight?" on or off — only before the 6:20 pm auto check-out. */
export async function toggleNightShift(userId: string, on: boolean): Promise<SessionView> {
  const now = new Date();
  const { workplace } = await workplaceOf(userId);
  await applyAutoCheckouts({ userId }, now);
  const { schedule, date } = await currentDay(workplace.id, now);
  const session = await db.attendanceSession.findUnique({ where: { userId_workDate: { userId, workDate: dateColumn(date) } } });
  if (!session || session.checkOutAt) throw new AppError("not_checked_in", 409);
  if (!canToggleNightShift(now, schedule)) throw new AppError("night_toggle_closed", 409);
  const updated = await db.attendanceSession.update({
    where: { id: session.id },
    data: { nightShift: on, nightShiftSetBy: on ? "STAFF" : null },
  });
  return toView(updated);
}

/** Staff home: today's session, rules to show, and this month's counts. */
export async function today(userId: string): Promise<TodayResponse> {
  const now = new Date();
  const { workplace } = await workplaceOf(userId);
  await applyAutoCheckouts({ userId }, now);
  const { schedule, date } = await currentDay(workplace.id, now);

  const [session, monthRows, marked, note] = await Promise.all([
    db.attendanceSession.findUnique({ where: { userId_workDate: { userId, workDate: dateColumn(date) } } }),
    db.attendanceSession.findMany({
      where: { userId, workDate: { gte: dateColumn(`${date.slice(0, 7)}-01`), lte: dateColumn(date) } },
      select: { flags: true },
    }),
    markedByAdmin(workplace.id, userId, date),
    db.workNote.findUnique({ where: { userId_workDate: { userId, workDate: dateColumn(date) } }, select: { text: true } }),
  ]);

  const count = (flag: string) => monthRows.filter((r) => r.flags.includes(flag)).length;
  return {
    now: now.toISOString(),
    workDate: date,
    isWeeklyOff: isWeeklyOff(date, schedule),
    session: session ? await toView(session) : null,
    canToggleNightShift: canToggleNightShift(now, schedule),
    nightShiftMarkedByAdmin: marked,
    shift: { start: schedule.shiftStart, end: schedule.shiftEnd, breaks: schedule.breaks, fullShiftMinutes: fullShiftMinutes(schedule) },
    month: {
      present: monthRows.length,
      late: count("late"),
      earlyLeave: count("early_leave"),
      halfDay: count("half_day"),
      sundayWork: count("sunday"),
    },
    workNote: note?.text ?? null,
  };
}

/** Staff writes what they're working on today (required before check-out). */
export async function saveWorkNote(userId: string, text: string) {
  if (text.length < 3) throw new AppError("work_note_required", 422);
  const { workplace } = await workplaceOf(userId);
  const { date } = await currentDay(workplace.id, new Date());
  const key = { userId_workDate: { userId, workDate: dateColumn(date) } };
  const note = await db.workNote.upsert({ where: key, create: { userId, workDate: dateColumn(date), text }, update: { text } });
  return { workDate: date, text: note.text };
}

/** Kiosk screen: the current QR and the last few scans. */
export async function kioskQr(kioskUserId: string): Promise<KioskQrResponse> {
  const { workplace } = await workplaceOf(kioskUserId);
  const now = new Date();
  const { date } = await currentDay(workplace.id, now);
  const recent = await db.attendanceSession.findMany({
    where: { workplaceId: workplace.id, workDate: dateColumn(date) },
    orderBy: { updatedAt: "desc" },
    take: 4,
    select: { checkInAt: true, checkOutAt: true, checkOutSource: true, user: { select: { name: true } } },
  });
  return {
    ...kioskPayload(workplace.id, now.getTime()),
    periodSeconds: QR_PERIOD_SECONDS,
    workplaceName: workplace.name,
    recent: recent.map((r) => {
      const out = r.checkOutAt && r.checkOutSource === "STAFF";
      return {
        name: r.user.name.split(" ")[0] ?? r.user.name,
        time: (out ? r.checkOutAt! : r.checkInAt).toISOString(),
        action: out ? "out" : "in",
      };
    }),
  };
}

/** Test mode: the admin's own screen can show the check-in QR. */
export async function testQr(adminUserId: string) {
  const { workplace } = await workplaceOf(adminUserId);
  if (!workplace.testMode) return { enabled: false as const };
  return { enabled: true as const, ...kioskPayload(workplace.id, Date.now()), periodSeconds: QR_PERIOD_SECONDS, workplaceName: workplace.name };
}

/** Is test mode on for this person's workshop? */
export async function testModeFor(userId: string): Promise<boolean> {
  const { workplace } = await workplaceOf(userId);
  return workplace.testMode;
}

/** Test mode only: the current check-in code, so a staff member can check in without scanning. */
export async function testCodeForStaff(userId: string) {
  const { workplace } = await workplaceOf(userId);
  if (!workplace.testMode) throw new AppError("test_mode_off", 409);
  return kioskPayload(workplace.id, Date.now());
}

export async function setTestMode(adminUserId: string, on: boolean, ip: string | null) {
  const { workplace } = await workplaceOf(adminUserId);
  await db.workplace.update({ where: { id: workplace.id }, data: { testMode: on } });
  await db.auditLog.create({
    data: { actorId: adminUserId, action: on ? "settings.test_mode_on" : "settings.test_mode_off", entityType: "workplace", entityId: workplace.id, ipAddress: ip },
  });
  return testQr(adminUserId);
}

const PAGE_SIZE = 10;

/** Admin Today board: every active staff member with today's status. Filtered and paged on the server. */
export async function board(
  adminUserId: string,
  params: { filter: string; page: number; q: string; pageSize?: number },
): Promise<BoardResponse> {
  const now = new Date();
  const { workplace } = await workplaceOf(adminUserId);
  await applyAutoCheckouts({ workplaceId: workplace.id }, now);
  const { schedule, date } = await currentDay(workplace.id, now);
  const off = isWeeklyOff(date, schedule);

  const staff = await db.user.findMany({
    where: { status: "ACTIVE", kind: "PERSON", workplaceId: workplace.id, roles: { some: { role: { key: "staff" } } } },
    select: {
      id: true,
      name: true,
      designation: true,
      attendance: { where: { workDate: dateColumn(date) }, take: 1 },
      workNotes: { where: { workDate: dateColumn(date) }, take: 1, select: { text: true } },
    },
    orderBy: { name: "asc" },
  });

  const rows = staff.map((u) => {
    const s = u.attendance[0];
    let status: BoardStatus;
    if (!s) status = off ? "off" : "absent";
    else if (s.checkOutAt) status = "checked_out";
    else if (s.nightShift) status = "night";
    else if (s.flags.includes("late")) status = "late";
    else status = "present";
    return {
      userId: u.id,
      name: u.name,
      designation: u.designation,
      status,
      checkInAt: s?.checkInAt.toISOString() ?? null,
      checkOutAt: s?.checkOutAt?.toISOString() ?? null,
      workedMinutes: s ? workedMinutes(s.checkInAt, s.checkOutAt ?? now, schedule) : 0,
      flags: s?.flags ?? [],
      nightShift: s?.nightShift ?? false,
      workNote: u.workNotes[0]?.text ?? null,
    };
  });

  const inNow = (r: (typeof rows)[number]) => r.status === "present" || r.status === "late" || r.status === "night";
  const counts = {
    all: rows.length,
    present: rows.filter(inNow).length,
    late: rows.filter((r) => r.flags.includes("late")).length,
    absent: rows.filter((r) => r.status === "absent").length,
    checked_out: rows.filter((r) => r.status === "checked_out").length,
    night: rows.filter((r) => r.nightShift).length,
  };

  const q = params.q.trim().toLowerCase();
  const matching = rows.filter((r) => {
    const byFilter =
      params.filter === "present" ? inNow(r)
      : params.filter === "late" ? r.flags.includes("late")
      : params.filter === "absent" ? r.status === "absent"
      : params.filter === "checked_out" ? r.status === "checked_out"
      : params.filter === "night" ? r.nightShift
      : true;
    return byFilter && (!q || r.name.toLowerCase().includes(q) || (r.designation ?? "").toLowerCase().includes(q));
  });
  const pageSize = Math.min(Math.max(1, params.pageSize ?? PAGE_SIZE), 200);
  const pageCount = Math.max(1, Math.ceil(matching.length / pageSize));
  const page = Math.min(Math.max(1, params.page), pageCount);

  return {
    workDate: date,
    locationSet: workplace.latitude !== null && workplace.longitude !== null,
    counts,
    rows: matching.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    total: matching.length,
  };
}

/** Admin marks night shift for some staff (or everyone) tonight. */
export async function markNightShift(adminUserId: string, userIds: string[] | null) {
  const now = new Date();
  const { workplace } = await workplaceOf(adminUserId);
  const { date } = await currentDay(workplace.id, now);
  const targets = userIds ?? [null];
  await db.nightShiftMark.createMany({
    data: targets.map((userId) => ({ workplaceId: workplace.id, workDate: dateColumn(date), userId, createdById: adminUserId })),
  });
  // Open sessions pick it up straight away.
  await db.attendanceSession.updateMany({
    where: {
      workplaceId: workplace.id,
      workDate: dateColumn(date),
      checkOutAt: null,
      ...(userIds ? { userId: { in: userIds } } : {}),
    },
    data: { nightShift: true, nightShiftSetBy: "ADMIN" },
  });
  await db.auditLog.create({
    data: { actorId: adminUserId, action: "attendance.night_shift_marked", entityType: "workplace", entityId: workplace.id, after: { date, userIds } },
  });
  return { workDate: date };
}
