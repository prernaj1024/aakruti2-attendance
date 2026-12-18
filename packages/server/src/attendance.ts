/**
 * Attendance logic shared by the web app and the background worker.
 * (No Next.js or React here — the worker runs it as a plain Node process.)
 */
import { autoCheckoutFor, DEFAULT_SCHEDULE, type Schedule } from "@aakruti/core/attendance";
import { db } from "@aakruti/db";
import { notify } from "./notify";

/** DB date column value for a "YYYY-MM-DD" work date. */
export function dateColumn(workDate: string): Date {
  return new Date(`${workDate}T00:00:00Z`);
}

export function dateString(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** The schedule in force for a workplace on a work date (latest effectiveFrom ≤ date). */
export async function scheduleFor(workplaceId: string, workDate: string): Promise<Schedule> {
  const row = await db.scheduleSettings.findFirst({
    where: { workplaceId, effectiveFrom: { lte: dateColumn(workDate) } },
    orderBy: { effectiveFrom: "desc" },
  });
  if (!row) return DEFAULT_SCHEDULE;
  return {
    shiftStart: row.shiftStart,
    shiftEnd: row.shiftEnd,
    lateGraceMinutes: row.lateGraceMinutes,
    earliestCheckIn: row.earliestCheckIn,
    halfDayLine: row.halfDayLine,
    autoCheckoutAt: row.autoCheckoutAt,
    nightStart: row.nightStart,
    dayCutoff: row.dayCutoff,
    breaks: row.breaks as Schedule["breaks"],
    nightPayTiers: row.nightPayTiers as Schedule["nightPayTiers"],
    weeklyOff: row.weeklyOff,
  };
}

/** Is there an admin night-shift mark covering this person on this date? */
export async function markedByAdmin(workplaceId: string, userId: string, workDate: string): Promise<boolean> {
  const mark = await db.nightShiftMark.findFirst({
    where: { workplaceId, workDate: dateColumn(workDate), OR: [{ userId }, { userId: null }] },
    select: { id: true },
  });
  return Boolean(mark);
}

/**
 * Closes sessions that should have been closed: 6:20 pm (recorded as 6:00 pm),
 * or 2 am for night shifts. Auto check-outs never earn night pay.
 * Returns how many sessions were closed.
 */
export async function applyAutoCheckouts(filter: { userId?: string; workplaceId?: string } = {}, now = new Date()) {
  const open = await db.attendanceSession.findMany({ where: { checkOutAt: null, ...filter } });
  let closed = 0;
  for (const s of open) {
    const date = dateString(s.workDate);
    const schedule = await scheduleFor(s.workplaceId, date);
    // An admin mark counts as night shift even if the staff never switched it on.
    let nightShift = s.nightShift;
    if (!nightShift && (await markedByAdmin(s.workplaceId, s.userId, date))) {
      nightShift = true;
      await db.attendanceSession.update({ where: { id: s.id }, data: { nightShift: true, nightShiftSetBy: "ADMIN" } });
    }
    const auto = autoCheckoutFor({ workDate: date, nightShift }, now, schedule);
    if (!auto) continue;
    const res = await db.attendanceSession.updateMany({
      where: { id: s.id, checkOutAt: null },
      data: {
        checkOutAt: auto.recordAs,
        checkOutSource: "AUTO",
        nightPayPaise: 0,
        flags: { set: [...new Set([...s.flags, "auto_checkout"])] },
      },
    });
    closed += res.count;
    if (res.count) {
      await notify(s.userId, "auto_checkout", { date }, { href: "/attendance", dedupeKey: `auto:${s.id}` });
    }
  }
  return closed;
}
