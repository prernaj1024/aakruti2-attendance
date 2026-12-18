import "server-only";
import {
  workedMinutes,
  type DayCell,
  type DayStatus,
  type MonthCalendar,
  type MonthSummary,
  type Schedule,
  type WeekGridResponse,
} from "@aakruti/core/attendance";
import { addDays, eachDate, monthEnd, monthStart } from "@aakruti/core/calendar";
import { isDayOff, leaveDates, type DayContext } from "@aakruti/core/leave";
import { db, type AttendanceSession } from "@aakruti/db";
import { applyAutoCheckouts, dateColumn, dateString, ensureNationalHolidays, scheduleFor, todayWorkDate } from "@aakruti/server";
import { paging, staffWhere, workplaceIdOf } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";

export type ApprovedLeave = {
  userId: string;
  code: string;
  paid: boolean;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  paidDays: number;
};

/** Everything needed to judge a month for some staff: sessions, approved leave, holidays, rules. */
export function monthFacts(workplaceId: string, userIds: string[], month: string) {
  return rangeFacts(workplaceId, userIds, monthStart(month), monthEnd(month));
}

/** Same for any range of dates (e.g. one week). */
export async function rangeFacts(workplaceId: string, userIds: string[], first: string, last: string) {
  await ensureNationalHolidays([...new Set([first.slice(0, 4), last.slice(0, 4)])], workplaceId);
  const [schedule, sessions, leaves, holidays, workNotes] = await Promise.all([
    scheduleFor(workplaceId, first),
    db.attendanceSession.findMany({
      where: { userId: { in: userIds }, workDate: { gte: dateColumn(first), lte: dateColumn(last) } },
    }),
    db.leaveRequest.findMany({
      where: {
        userId: { in: userIds },
        status: "APPROVED",
        startDate: { lte: dateColumn(last) },
        endDate: { gte: dateColumn(first) },
      },
      include: { leaveType: { select: { code: true, paid: true } } },
    }),
    // A wider window, so leave that runs past the range still skips its holidays.
    db.holiday.findMany({ where: { workplaceId, date: { gte: dateColumn(addDays(first, -60)), lte: dateColumn(addDays(last, 60)) } } }),
    db.workNote.findMany({
      where: { userId: { in: userIds }, workDate: { gte: dateColumn(first), lte: dateColumn(last) } },
      select: { userId: true, workDate: true, text: true },
    }),
  ]);
  const holidayMap = new Map(holidays.map((h) => [dateString(h.date), h.name]));
  const ctx: DayContext = { weeklyOff: schedule.weeklyOff, holidays: new Set(holidayMap.keys()) };
  return {
    schedule,
    ctx,
    holidayMap,
    sessions,
    workNotes,
    leaves: leaves.map<ApprovedLeave>((l) => ({
      userId: l.userId,
      code: l.leaveType.code,
      paid: l.leaveType.paid,
      startDate: dateString(l.startDate),
      endDate: dateString(l.endDate),
      halfDay: l.halfDay !== null,
      paidDays: l.leaveType.paid ? l.paidDays : 0,
    })),
  };
}

const istDate = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** First day of work: the joining date, or the day the account was made if none was entered. */
export const startDate = (u: { joinedOn: Date | null; createdAt: Date }) => (u.joinedOn ? dateString(u.joinedOn) : istDate(u.createdAt));

/** Leave per date, paid days first in date order (same rule as the salary engine). */
export function leaveByDate(leaves: ApprovedLeave[], ctx: DayContext) {
  const map = new Map<string, { code: string; paid: number; unpaid: number }>();
  for (const l of leaves) {
    let paidLeft = l.paidDays;
    for (const date of leaveDates(l.startDate, l.endDate, ctx)) {
      const portion = l.halfDay ? 0.5 : 1;
      const paid = Math.min(portion, paidLeft);
      paidLeft -= paid;
      const cur = map.get(date);
      map.set(date, { code: l.code, paid: (cur?.paid ?? 0) + paid, unpaid: (cur?.unpaid ?? 0) + portion - paid });
    }
  }
  return map;
}

export function buildDays(input: {
  dates: string[];
  today: string;
  joinedOn: string | null;
  schedule: Schedule;
  ctx: DayContext;
  holidayMap: Map<string, string>;
  sessions: AttendanceSession[];
  leaves: ApprovedLeave[];
  workNotes?: { workDate: Date; text: string }[];
}): { days: DayCell[]; summary: MonthSummary } {
  const sessions = new Map(input.sessions.map((s) => [dateString(s.workDate), s]));
  const notes = new Map((input.workNotes ?? []).map((n) => [dateString(n.workDate), n.text]));
  const leave = leaveByDate(input.leaves, input.ctx);
  const summary: MonthSummary = { present: 0, absent: 0, leave: 0, late: 0, earlyLeave: 0, halfDay: 0, sundayWork: 0, nightShifts: 0 };

  const days = input.dates.map<DayCell>((date) => {
    const s = sessions.get(date);
    const off = isDayOff(date, input.ctx);
    const holidayName = input.holidayMap.get(date) ?? null;
    const l = leave.get(date);
    let status: DayStatus;

    if (s) {
      if (off) status = "sunday_work";
      else if (s.flags.includes("half_day")) status = "half_day";
      else if (s.flags.includes("late")) status = "late";
      else status = "present";
    } else if (input.joinedOn && date < input.joinedOn) status = "not_employed";
    else if (holidayName) status = "holiday";
    else if (off) status = "off";
    else if (l) status = l.paid > 0 ? "leave" : "leave_unpaid";
    else if (date >= input.today) status = "future";
    else status = "absent";

    if (s) {
      if (off) summary.sundayWork++;
      else summary.present++;
      if (!off && s.flags.includes("late")) summary.late++;
      if (!off && s.flags.includes("early_leave")) summary.earlyLeave++;
      if (!off && s.flags.includes("half_day")) summary.halfDay++;
      if (s.nightShift) summary.nightShifts++;
    }
    if (status === "absent") summary.absent++;
    if (l && status !== "not_employed") summary.leave += l.paid + l.unpaid;

    return {
      date,
      status,
      flags: s?.flags ?? [],
      nightShift: s?.nightShift ?? false,
      checkInAt: s?.checkInAt.toISOString() ?? null,
      checkOutAt: s?.checkOutAt?.toISOString() ?? null,
      workedMinutes: s ? workedMinutes(s.checkInAt, s.checkOutAt ?? new Date(), input.schedule) : 0,
      leaveCode: l?.code ?? null,
      holidayName,
      waived: s?.waivedFlags ?? [],
      remark: s?.note ?? null,
      workNote: notes.get(date) ?? null,
    };
  });
  return { days, summary };
}

/** Staff calendar: one person's month. */
export async function monthCalendar(userId: string, month: string): Promise<MonthCalendar> {
  const workplaceId = await workplaceIdOf(userId);
  await applyAutoCheckouts({ userId });
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { joinedOn: true, createdAt: true } });
  const facts = await monthFacts(workplaceId, [userId], month);
  const { days, summary } = buildDays({
    dates: eachDate(monthStart(month), monthEnd(month)),
    today: todayWorkDate(),
    joinedOn: startDate(user),
    ...facts,
  });
  return { month, days, summary };
}

/** Admin: one staff member's calendar month (same workshop only). */
export async function staffMonth(adminId: string, staffId: string, month: string): Promise<MonthCalendar> {
  const workplaceId = await workplaceIdOf(adminId);
  const staff = await db.user.findFirst({ where: { AND: [{ id: staffId }, staffWhere(workplaceId)] }, select: { id: true } });
  if (!staff) throw new AppError("not_found", 404);
  return monthCalendar(staffId, month);
}

const GRID_PAGE = 10;

/** Monday of the week a date falls in. */
export function weekStart(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((dow + 6) % 7));
}

type GridParams = { page: number; q: string };

/** Admin week view: staff × 7 days (Monday–Sunday). */
export function weekGrid(adminId: string, params: GridParams & { start: string }): Promise<WeekGridResponse> {
  const start = weekStart(params.start);
  return staffGrid(adminId, start, addDays(start, 6), params);
}

/** Admin month view: staff × every day of the month. */
export function monthGrid(adminId: string, params: GridParams & { month: string }): Promise<WeekGridResponse> {
  return staffGrid(adminId, monthStart(params.month), monthEnd(params.month), params);
}

/** Staff × dates, searched and paged on the server. */
async function staffGrid(adminId: string, start: string, end: string, params: GridParams): Promise<WeekGridResponse> {
  const workplaceId = await workplaceIdOf(adminId);
  await applyAutoCheckouts({ workplaceId });
  const q = params.q.trim();
  const where = {
    AND: [
      staffWhere(workplaceId),
      { status: "ACTIVE" as const },
      q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { designation: { contains: q, mode: "insensitive" as const } }] } : {},
    ],
  };
  const total = await db.user.count({ where });
  const { page, skip, take } = paging(total, params.page, GRID_PAGE);
  const staff = await db.user.findMany({
    where,
    orderBy: { name: "asc" },
    skip,
    take,
    select: { id: true, name: true, designation: true, joinedOn: true, createdAt: true },
  });
  const facts = await rangeFacts(
    workplaceId,
    staff.map((s) => s.id),
    start,
    end,
  );
  const today = todayWorkDate();
  const dates = eachDate(start, end);
  return {
    start,
    end,
    dates,
    rows: staff.map((s) => ({
      userId: s.id,
      name: s.name,
      designation: s.designation,
      ...buildDays({
        dates,
        today,
        joinedOn: startDate(s),
        schedule: facts.schedule,
        ctx: facts.ctx,
        holidayMap: facts.holidayMap,
        sessions: facts.sessions.filter((x) => x.userId === s.id),
        leaves: facts.leaves.filter((x) => x.userId === s.id),
        workNotes: facts.workNotes.filter((x) => x.userId === s.id),
      }),
    })),
    total,
    page,
    pageSize: GRID_PAGE,
  };
}
