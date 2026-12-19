import "server-only";
import {
  checkInFlags,
  checkOutFlags,
  checkOutInstantInWorkDay,
  DEFAULT_SCHEDULE,
  instantInWorkDay,
  nightPayPaise,
} from "@aakruti/core/attendance";
import { addDays, eachDate } from "@aakruti/core/calendar";
import { db, type Prisma } from "@aakruti/db";
import {
  applyCompOffs,
  applyLeaveCredits,
  dateColumn,
  dateString,
  ensureLeaveTypes,
  ensureNationalHolidays,
  scheduleFor,
  todayWorkDate,
} from "@aakruti/server";
import { lockMonth } from "@/features/salary/server/service";
import { DEMO_ADMIN_EMAIL, DEMO_STAFF, type DemoWho } from "./accounts";

/** Roughly the centre of Mumbai — the demo skips the location check anyway (test mode). */
const DEMO_LOCATION = { latitude: 19.07609, longitude: 72.877426 };

const ist = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00+05:30`);

function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
const lastDayOf = (month: string) => addDays(`${shiftMonth(month, 1)}-01`, -1);
const dayOfWeek = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

async function demoWorkplace() {
  const workplace = await db.workplace.findFirst({ orderBy: { createdAt: "asc" } });
  if (!workplace) throw new Error("No workplace yet: run `pnpm db:seed` against this database first.");
  return workplace;
}

async function isWorkdayFn(workplaceId: string, from: string, to: string) {
  const schedule = await scheduleFor(workplaceId, from);
  const holidays = new Set(
    (await db.holiday.findMany({ where: { workplaceId, date: { gte: dateColumn(from), lte: dateColumn(to) } } })).map((h) => dateString(h.date)),
  );
  return { schedule, isWorkday: (d: string) => !schedule.weeklyOff.includes(dayOfWeek(d)) && !holidays.has(d) };
}

/**
 * Wipes everything visitors changed and rebuilds the demo around today's date:
 * two finished months (the older one locked, so payslips exist), this month up to
 * yesterday, a correction and a leave request waiting for the admin.
 * Only for the demo database — the caller checks DEMO_MODE.
 */
export async function resetDemo(now = new Date()) {
  const workplace = await demoWorkplace();
  const workplaceId = workplace.id;
  const roles = Object.fromEntries((await db.role.findMany()).map((r) => [r.key, r.id]));
  if (!roles.admin || !roles.staff) throw new Error("Roles missing: run `pnpm db:seed` against this database first.");

  const today = todayWorkDate(now);
  const m0 = today.slice(0, 7);
  const m1 = shiftMonth(m0, -1);
  const m2 = shiftMonth(m0, -2);
  const first = `${m2}-01`;

  // ---------- wipe: visitors' extra staff (cascades their rows), then all activity
  const phones = Object.values(DEMO_STAFF).map((s) => s.phone);
  const keep = await db.user.findMany({
    where: { OR: [{ phone: { in: phones } }, { email: DEMO_ADMIN_EMAIL }, { roles: { some: { role: { key: { in: ["admin", "kiosk"] } } } } }] },
    select: { id: true },
  });
  await db.user.deleteMany({ where: { id: { notIn: keep.map((u) => u.id) } } });
  await db.$transaction([
    db.salaryAdjustment.deleteMany(),
    db.salaryLine.deleteMany(),
    db.salaryRun.deleteMany(),
    db.leaveLedgerEntry.deleteMany(),
    db.compOff.deleteMany(),
    db.leaveRequest.deleteMany(),
    db.correctionRequest.deleteMany(),
    db.nightShiftMark.deleteMany(),
    db.workNote.deleteMany(),
    db.attendanceSession.deleteMany(),
    db.document.deleteMany(),
    db.notification.deleteMany(),
    db.loginQrToken.deleteMany(),
    db.device.deleteMany(),
    db.session.deleteMany(),
    db.loginAttempt.deleteMany(),
    db.auditLog.deleteMany(),
    db.holiday.deleteMany(),
    db.leaveType.deleteMany(),
    db.scheduleSettings.deleteMany(),
  ]);

  // ---------- settings back to defaults; test mode on so visitors can check in without the kiosk or GPS
  const { breaks, nightPayTiers, ...times } = DEFAULT_SCHEDULE;
  await db.scheduleSettings.create({ data: { workplaceId, effectiveFrom: dateColumn("2026-01-01"), ...times, breaks, nightPayTiers } });
  await db.workplace.update({ where: { id: workplaceId }, data: { ...DEMO_LOCATION, radiusMeters: 100, testMode: true } });
  await ensureLeaveTypes(workplaceId);
  const years = [...new Set([first.slice(0, 4), today.slice(0, 4), String(Number(today.slice(0, 4)) + 1)])];
  await ensureNationalHolidays(years, workplaceId);

  // ---------- people
  const admin = await db.user.upsert({
    where: { email: DEMO_ADMIN_EMAIL },
    update: { name: "Demo Admin", status: "ACTIVE", deactivatedAt: null, workplaceId, totpSecretEnc: null, totpEnabledAt: null },
    create: { name: "Demo Admin", email: DEMO_ADMIN_EMAIL, workplaceId, roles: { create: { roleId: roles.admin } } },
  });
  const users = {} as Record<DemoWho, { id: string }>;
  for (const [who, s] of Object.entries(DEMO_STAFF) as [DemoWho, (typeof DEMO_STAFF)[DemoWho]][]) {
    const profile = {
      name: s.name,
      designation: s.designation,
      status: "ACTIVE" as const,
      deactivatedAt: null,
      workplaceId,
      locale: "en",
      salaryPaise: s.salary * 100,
      joinedOn: dateColumn(who === "divya" ? `${m2}-16` : first),
    };
    users[who] = await db.user.upsert({
      where: { phone: s.phone },
      update: profile,
      create: { ...profile, phone: s.phone, roles: { create: { roleId: roles.staff } } },
      select: { id: true },
    });
  }

  // ---------- attendance
  const { schedule, isWorkday } = await isWorkdayFn(workplaceId, first, addDays(today, 30));
  const types = Object.fromEntries((await db.leaveType.findMany({ where: { workplaceId } })).map((t) => [t.code, t]));
  const sessions: Prisma.AttendanceSessionCreateManyInput[] = [];
  type Day = { in: string; out?: string; night?: boolean };
  const put = (who: DemoWho, date: string, d: Day) => {
    const checkInAt = instantInWorkDay(date, d.in, schedule.dayCutoff);
    const checkOutAt = d.out ? checkOutInstantInWorkDay(date, d.out, schedule.dayCutoff) : null;
    const inFlags = checkInFlags(checkInAt, schedule);
    const outFlags = !checkOutAt || d.night || inFlags.includes("sunday") ? [] : checkOutFlags(checkOutAt, schedule);
    sessions.push({
      userId: users[who].id,
      workplaceId,
      workDate: dateColumn(date),
      checkInAt,
      checkInSource: "STAFF",
      checkOutAt,
      checkOutSource: checkOutAt ? "STAFF" : null,
      nightShift: Boolean(d.night),
      nightShiftSetBy: d.night ? "STAFF" : null,
      nightPayPaise: checkOutAt ? nightPayPaise(checkOutAt, schedule, { nightShift: Boolean(d.night), verified: true }) : 0,
      flags: [...new Set([...inFlags, ...outFlags])],
    });
  };
  /** An on-time day with a little variety in the minutes. */
  const normal = (date: string, seed: number): Day => {
    const n = Number(date.slice(8)) * 7 + seed * 5;
    return { in: `08:${String(48 + (n % 12)).padStart(2, "0")}`, out: `18:${String((n * 3) % 20).padStart(2, "0")}` };
  };

  const leaves: { who: DemoWho; code: string; date: string; days: number; reason: string; halfDay?: "FIRST" }[] = [];
  const notes: [DemoWho, string, string][] = [];

  /** A full month with the same story every time: night shifts, late marks, leave, absences, a half day. */
  function finishedMonth(month: string) {
    const days = eachDate(`${month}-01`, lastDayOf(month));
    const wd = days.filter(isWorkday);
    const at = (i: number) => wd.at(i)!;

    const nights: Record<string, string> = { [at(5)]: "23:00", [at(10)]: "00:15", [at(15)]: "02:00" };
    const sunday = days.find((d) => dayOfWeek(d) === 0 && d > at(3));
    for (const d of wd) put("anil", d, nights[d] ? { in: "09:02", out: nights[d], night: true } : normal(d, 1));
    if (sunday) put("anil", sunday, { in: "09:00", out: "15:00" });
    notes.push(["anil", at(5), "Setting stones on the bridal necklace — staying late to finish"]);
    if (sunday) notes.push(["anil", sunday, "Sunday: finishing the Ganesh pendant order"]);

    const late: Record<string, string> = { [at(1)]: "09:45", [at(5)]: "09:52", [at(9)]: "10:05", [at(13)]: "09:40" };
    for (const d of wd) {
      if (d === at(7) || d === at(-3)) continue;
      put("bhavna", d, d === at(-5) ? { in: "13:30", out: "18:05" } : late[d] ? { in: late[d], out: "18:10" } : normal(d, 2));
    }
    leaves.push({ who: "bhavna", code: "CL", date: at(7), days: 1, reason: "Sister's engagement" });
    leaves.push({ who: "bhavna", code: "SL", date: at(-3), days: 1, reason: "Fever, doctor advised rest" });
    notes.push(["bhavna", at(8), "Polishing gold bangles (24 pcs)"]);

    const early = new Set([at(4), at(9), at(14)]);
    for (const d of wd) {
      if (d === at(2) || d === at(12) || d === at(6)) continue;
      put("chetan", d, early.has(d) ? { in: "08:58", out: "17:15" } : normal(d, 3));
    }
    leaves.push({ who: "chetan", code: "UNPAID", date: at(6), days: 1, reason: "Going to native village" });
    notes.push(["chetan", at(4), "Casting rings batch #14"]);

    for (const d of wd) {
      put("demo", d, d === at(2) ? { in: "09:40", out: "18:05" } : d === at(-2) ? { in: "13:45", out: "18:10" } : normal(d, 4));
    }
    leaves.push({ who: "demo", code: "CL", date: at(-2), days: 0.5, reason: "Bank work in the morning", halfDay: "FIRST" });
    notes.push(["demo", at(-2), "Afternoon: polishing chains"]);

    for (const d of wd) if (d >= `${m2}-16` && d !== at(-6)) put("divya", d, normal(d, 5));
    notes.push(["divya", at(10), "Designing the festive earring collection"]);
  }
  finishedMonth(m2);
  finishedMonth(m1);

  // This month up to yesterday: ordinary days, one absence, and a late day Demo Staff asks to correct.
  const thisMonth = today > `${m0}-01` ? eachDate(`${m0}-01`, addDays(today, -1)).filter(isWorkday) : [];
  const correctionDay = thisMonth.at(-1);
  thisMonth.forEach((d, i) => {
    (Object.keys(DEMO_STAFF) as DemoWho[]).forEach((who, k) => {
      if (who === "chetan" && i === 1) return;
      put(who, d, who === "demo" && d === correctionDay ? { in: "10:10", out: "18:05" } : normal(d, k));
    });
  });
  await db.attendanceSession.createMany({ data: sessions });
  await db.workNote.createMany({ data: notes.map(([who, d, text]) => ({ userId: users[who].id, workDate: dateColumn(d), text })), skipDuplicates: true });

  // ---------- leave: monthly credits for the finished months, this month's credit through the real job
  await db.leaveLedgerEntry.createMany({
    data: [m2, m1].flatMap((period) =>
      Object.values(users).flatMap(({ id }) =>
        Object.values(types)
          .filter((t) => t.balanceKind === "LEDGER" && t.monthlyCredit > 0)
          .map((t) => ({ userId: id, leaveTypeId: t.id, kind: "MONTHLY_CREDIT" as const, period, days: t.monthlyCredit, createdAt: ist(`${period}-01`, "00:05") })),
      ),
    ),
    skipDuplicates: true,
  });
  for (const l of leaves) {
    const t = types[l.code]!;
    const paid = t.paid ? l.days : 0;
    const request = await db.leaveRequest.create({
      data: {
        userId: users[l.who].id,
        workplaceId,
        leaveTypeId: t.id,
        startDate: dateColumn(l.date),
        endDate: dateColumn(l.date),
        halfDay: l.halfDay ?? null,
        days: l.days,
        paidDays: paid,
        unpaidDays: l.days - paid,
        reason: l.reason,
        status: "APPROVED",
        decidedAt: ist(addDays(l.date, -2), "10:30"),
        createdAt: ist(addDays(l.date, -3), "11:00"),
      },
    });
    if (paid > 0 && t.balanceKind === "LEDGER") {
      await db.leaveLedgerEntry.create({
        data: { userId: users[l.who].id, leaveTypeId: t.id, kind: "LEAVE_TAKEN", days: -paid, requestId: request.id, createdAt: ist(addDays(l.date, -2), "10:30") },
      });
    }
  }
  await applyLeaveCredits(now);

  // ---------- waiting for the admin
  if (correctionDay) {
    await db.correctionRequest.create({
      data: {
        userId: users.demo.id,
        workplaceId,
        workDate: dateColumn(correctionDay),
        requestedCheckIn: instantInWorkDay(correctionDay, "09:10", schedule.dayCutoff),
        reason: "The gate scanner was not working, I reached at 9:10",
        createdAt: ist(correctionDay, "18:20"),
      },
    });
  }
  const nextWorkday = eachDate(addDays(today, 2), addDays(today, 30)).find(isWorkday);
  if (nextWorkday) {
    const cl = types.CL!;
    await db.leaveRequest.create({
      data: {
        userId: users.bhavna.id,
        workplaceId,
        leaveTypeId: cl.id,
        startDate: dateColumn(nextWorkday),
        endDate: dateColumn(nextWorkday),
        days: 1,
        reason: "Family function out of town",
        status: "PENDING",
      },
    });
  }

  await applyCompOffs(now);
  // The older month is locked through the real salary flow, so staff have a payslip to open.
  await lockMonth(admin.id, m2, null);
  await ensureDemoToday(now);
  return { sessions: sessions.length, lockedMonth: m2 };
}

/** Today's board shouldn't look empty: a few people checked in (Demo Staff is left for the visitor). */
export async function ensureDemoToday(now = new Date()) {
  const workplace = await demoWorkplace();
  const today = todayWorkDate(now);
  const { schedule, isWorkday } = await isWorkdayFn(workplace.id, today, today);
  if (!isWorkday(today)) return;

  const istNow = new Date(now.getTime() + 330 * 60_000);
  const minutesNow = istNow.getUTCHours() * 60 + istNow.getUTCMinutes();
  const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
  const plan: [DemoWho, string, string][] = [
    ["anil", "08:52", "18:04"],
    ["bhavna", "09:41", "18:12"],
    ["chetan", "08:57", "18:02"],
  ];
  for (const [who, inAt, outAt] of plan) {
    if (minutesNow < toMinutes(inAt) + 5) continue;
    const user = await db.user.findUnique({ where: { phone: DEMO_STAFF[who].phone }, select: { id: true } });
    if (!user) continue;
    const exists = await db.attendanceSession.findUnique({ where: { userId_workDate: { userId: user.id, workDate: dateColumn(today) } } });
    if (exists) continue;
    const checkInAt = instantInWorkDay(today, inAt, schedule.dayCutoff);
    const checkOutAt = minutesNow >= toMinutes(outAt) + 5 ? checkOutInstantInWorkDay(today, outAt, schedule.dayCutoff) : null;
    await db.attendanceSession.create({
      data: {
        userId: user.id,
        workplaceId: workplace.id,
        workDate: dateColumn(today),
        checkInAt,
        checkInSource: "STAFF",
        checkOutAt,
        checkOutSource: checkOutAt ? "STAFF" : null,
        flags: [...new Set([...checkInFlags(checkInAt, schedule), ...(checkOutAt ? checkOutFlags(checkOutAt, schedule) : [])])],
      },
    });
  }
}
