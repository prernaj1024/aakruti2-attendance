/**
 * Scheduled jobs (PLAN.md §8 "Automatic"). Every job is idempotent — unique keys
 * in the database make a second run a no-op — so the worker can run them every
 * minute and pages can run them on read without double credits.
 */
import { addDays, monthStart } from "@aakruti/core/calendar";
import { workDate as workDateOfInstant, workedMinutes, DEFAULT_SCHEDULE, instantInWorkDay } from "@aakruti/core/attendance";
import { db, type Prisma } from "@aakruti/db";
import { dateColumn, dateString, scheduleFor } from "./attendance";
import { notify } from "./notify";

/** Sunday work of at least this long earns one comp-off day, which lapses after `validDays`. */
export const COMP_OFF_RULES = { minMinutes: 240, validDays: 60, warnDaysBefore: 7 } as const;

export const DEFAULT_LEAVE_TYPES = [
  { code: "CL", name: "Casual leave", nameHi: "आकस्मिक अवकाश", balanceKind: "LEDGER", monthlyCredit: 1, clubbingRestricted: true, clubbableWith: [], paid: true, sortOrder: 1 },
  { code: "SL", name: "Sick leave", nameHi: "बीमारी अवकाश", balanceKind: "LEDGER", monthlyCredit: 2, clubbingRestricted: false, clubbableWith: [], paid: true, sortOrder: 2 },
  { code: "COMP_OFF", name: "Comp-off", nameHi: "कम्प-ऑफ़", balanceKind: "COMP_OFF", monthlyCredit: 0, clubbingRestricted: false, clubbableWith: [], paid: true, sortOrder: 3 },
  { code: "UNPAID", name: "Unpaid leave", nameHi: "बिना वेतन अवकाश", balanceKind: "NONE", monthlyCredit: 0, clubbingRestricted: false, clubbableWith: [], paid: false, sortOrder: 4 },
] as const;

/** India's three national holidays — same date every year, paid for everyone. */
export const NATIONAL_HOLIDAYS = [
  { monthDay: "01-26", name: "Republic Day" },
  { monthDay: "08-15", name: "Independence Day" },
  { monthDay: "10-02", name: "Gandhi Jayanti" },
] as const;

/** Adds the national holidays for these years to every workplace (or one). Safe to repeat. */
export async function ensureNationalHolidays(years: string[], workplaceId?: string) {
  const workplaces = workplaceId ? [{ id: workplaceId }] : await db.workplace.findMany({ select: { id: true } });
  const data = workplaces.flatMap((wp) =>
    years.flatMap((y) =>
      NATIONAL_HOLIDAYS.map((h) => ({ workplaceId: wp.id, date: dateColumn(`${y}-${h.monthDay}`), name: h.name, kind: "NATIONAL" })),
    ),
  );
  const res = await db.holiday.createMany({ data, skipDuplicates: true });
  return res.count;
}

/** Today's work date in IST (cut-off 02:00). */
export const todayWorkDate = (now = new Date()) => workDateOfInstant(now, DEFAULT_SCHEDULE);

/** Start of a calendar date in IST, as an instant. */
const istMidnight = (date: string) => new Date(`${date}T00:00:00+05:30`);

export async function ensureLeaveTypes(workplaceId: string) {
  const count = await db.leaveType.count({ where: { workplaceId } });
  if (count > 0) return;
  await db.leaveType.createMany({
    data: DEFAULT_LEAVE_TYPES.map((t) => ({ ...t, clubbableWith: [...t.clubbableWith], workplaceId })),
    skipDuplicates: true,
  });
}

const staffOf = (workplaceId: string): Prisma.UserWhereInput => ({
  workplaceId,
  kind: "PERSON",
  status: "ACTIVE",
  roles: { some: { role: { key: "staff" } } },
});

/**
 * Leave balances for the current month:
 *  - 1 January: reset every balance to zero (leave year is Jan–Dec),
 *  - 1st of the month: types without carry-forward lose last month's unused days,
 *  - 1st of the month: credit the monthly allowance (2 SL + 1 CL by default).
 */
export async function applyLeaveCredits(now = new Date(), onlyUserId?: string) {
  const today = todayWorkDate(now);
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const workplaces = await db.workplace.findMany({ select: { id: true } });
  let created = 0;

  for (const wp of workplaces) {
    await ensureLeaveTypes(wp.id);
    const types = await db.leaveType.findMany({ where: { workplaceId: wp.id, active: true, balanceKind: "LEDGER" } });
    const staff = await db.user.findMany({
      where: { ...staffOf(wp.id), ...(onlyUserId ? { id: onlyUserId } : {}) },
      select: { id: true, joinedOn: true, createdAt: true },
    });
    if (types.length === 0 || staff.length === 0) continue;

    const done = await db.leaveLedgerEntry.findMany({
      where: {
        userId: { in: staff.map((s) => s.id) },
        OR: [{ kind: "MONTHLY_CREDIT", period: month }, { kind: "MONTHLY_LAPSE", period: month }, { kind: "YEARLY_RESET", period: year }],
      },
      select: { userId: true, leaveTypeId: true, kind: true },
    });
    const has = new Set(done.map((d) => `${d.userId}:${d.leaveTypeId}:${d.kind}`));

    for (const s of staff) {
      if (s.joinedOn && dateString(s.joinedOn) > `${month}-31`) continue;
      for (const t of types) {
        const key = (kind: string) => `${s.id}:${t.id}:${kind}`;
        const before = async (instant: Date) =>
          (
            await db.leaveLedgerEntry.aggregate({
              where: { userId: s.id, leaveTypeId: t.id, createdAt: { lt: instant } },
              _sum: { days: true },
            })
          )._sum.days ?? 0;

        const entries: Prisma.LeaveLedgerEntryCreateManyInput[] = [];
        if (!has.has(key("YEARLY_RESET")) && s.createdAt < istMidnight(`${year}-01-01`)) {
          const balance = await before(istMidnight(`${year}-01-01`));
          entries.push({ userId: s.id, leaveTypeId: t.id, kind: "YEARLY_RESET", period: year, days: -balance, note: "Yearly reset" });
        }
        if (!t.carryForward && !has.has(key("MONTHLY_LAPSE")) && s.createdAt < istMidnight(monthStart(month))) {
          const balance = await before(istMidnight(monthStart(month)));
          if (balance > 0) entries.push({ userId: s.id, leaveTypeId: t.id, kind: "MONTHLY_LAPSE", period: month, days: -balance });
        }
        if (!has.has(key("MONTHLY_CREDIT")) && t.monthlyCredit > 0) {
          entries.push({ userId: s.id, leaveTypeId: t.id, kind: "MONTHLY_CREDIT", period: month, days: t.monthlyCredit });
        }
        if (entries.length) {
          const res = await db.leaveLedgerEntry.createMany({ data: entries, skipDuplicates: true });
          created += res.count;
        }
      }
    }
  }
  return created;
}

/** Sunday work of 4 h+ earns a comp-off; available comp-offs past their expiry lapse. */
export async function applyCompOffs(now = new Date(), onlyUserId?: string) {
  const today = todayWorkDate(now);
  const since = dateColumn(addDays(today, -COMP_OFF_RULES.validDays));
  const sundays = await db.attendanceSession.findMany({
    where: { flags: { has: "sunday" }, checkOutAt: { not: null }, workDate: { gte: since }, ...(onlyUserId ? { userId: onlyUserId } : {}) },
  });
  let earned = 0;
  if (sundays.length) {
    const existing = new Set(
      (await db.compOff.findMany({ where: { sessionId: { in: sundays.map((s) => s.id) } }, select: { sessionId: true } })).map((c) => c.sessionId),
    );
    for (const s of sundays) {
      if (existing.has(s.id)) continue;
      const date = dateString(s.workDate);
      const schedule = await scheduleFor(s.workplaceId, date);
      if (workedMinutes(s.checkInAt, s.checkOutAt!, schedule) < COMP_OFF_RULES.minMinutes) continue;
      const expiresOn = addDays(date, COMP_OFF_RULES.validDays);
      const res = await db.compOff.createMany({
        data: [{ userId: s.userId, sessionId: s.id, earnedOn: s.workDate, expiresOn: dateColumn(expiresOn) }],
        skipDuplicates: true,
      });
      if (res.count) {
        earned++;
        await notify(s.userId, "comp_off_earned", { date, expires: expiresOn }, { href: "/leave", dedupeKey: `comp_earned:${s.id}` });
      }
    }
  }

  const userFilter = onlyUserId ? { userId: onlyUserId } : {};
  const lapsing = await db.compOff.findMany({ where: { status: "AVAILABLE", expiresOn: { lt: dateColumn(today) }, ...userFilter } });
  for (const c of lapsing) {
    await db.compOff.update({ where: { id: c.id }, data: { status: "LAPSED" } });
    await notify(c.userId, "comp_off_lapsed", { date: dateString(c.earnedOn) }, { href: "/leave", dedupeKey: `comp_lapsed:${c.id}` });
  }
  const soon = await db.compOff.findMany({
    where: {
      status: "AVAILABLE",
      expiresOn: { gte: dateColumn(today), lte: dateColumn(addDays(today, COMP_OFF_RULES.warnDaysBefore)) },
      ...userFilter,
    },
  });
  for (const c of soon) {
    await notify(c.userId, "comp_off_expiring", { date: dateString(c.expiresOn) }, { href: "/leave", dedupeKey: `comp_expiring:${c.id}` });
  }
  return { earned, lapsed: lapsing.length };
}

/** 6:00 pm: remind anyone still checked in (without night shift) that auto check-out is at 6:20. */
export async function sendNightReminders(now = new Date()) {
  const today = todayWorkDate(now);
  const open = await db.attendanceSession.findMany({
    where: { workDate: dateColumn(today), checkOutAt: null, nightShift: false },
    select: { id: true, userId: true, workplaceId: true },
  });
  let sent = 0;
  for (const s of open) {
    const schedule = await scheduleFor(s.workplaceId, today);
    const from = instantInWorkDay(today, schedule.shiftEnd, schedule.dayCutoff);
    const until = instantInWorkDay(today, schedule.autoCheckoutAt, schedule.dayCutoff);
    if (now < from || now >= until) continue;
    await notify(s.userId, "night_reminder", { time: schedule.autoCheckoutAt }, { href: "/home", dedupeKey: `night:${s.id}` });
    sent++;
  }
  return sent;
}
