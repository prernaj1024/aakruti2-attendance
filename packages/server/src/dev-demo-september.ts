/**
 * Development helper: a full September 2026 for the five demo staff, to see how salary and payslips work.
 *   tsx src/dev-demo-september.ts create   → attendance, leave, night shifts, Sunday work, work notes (+ 1–24 Oct)
 *   tsx src/dev-demo-september.ts remove   → takes all of it out again (and the September salary run)
 * The admin steps (manual entries, approving a correction, bonus / advance, locking the month) are done
 * through the app afterwards, so they go through the real rules. Only touches the demo phones 9000000001–5.
 * Refuses to run in production.
 */
import path from "node:path";
import type { Prisma } from "@aakruti/db";

process.loadEnvFile(path.resolve(import.meta.dirname, "../../../.env"));
if (process.env.NODE_ENV === "production") throw new Error("Not in production");

const { db } = await import("@aakruti/db");

const { checkInFlags, checkOutFlags, checkOutInstantInWorkDay, instantInWorkDay, nightPayPaise } = await import("@aakruti/core/attendance");
const { addDays, eachDate } = await import("@aakruti/core/calendar");
const { dateColumn, dateString, scheduleFor } = await import("./attendance");
const { applyCompOffs } = await import("./jobs");

const PHONES = { demo: "9000000001", anil: "9000000002", bhavna: "9000000003", chetan: "9000000004", divya: "9000000005" } as const;
type Who = keyof typeof PHONES;
const FIRST = "2026-09-01";
const LAST_FILL = "2026-10-24"; // the demo accounts were made on 26 Oct; 25 Oct is a Sunday
const ist = (date: string, hhmm = "10:00") => new Date(`${date}T${hhmm}:00+05:30`);

const users = Object.fromEntries(
  await Promise.all(
    (Object.entries(PHONES) as [Who, string][]).map(async ([k, phone]) => [k, await db.user.findUniqueOrThrow({ where: { phone } })] as const),
  ),
) as Record<Who, Awaited<ReturnType<typeof db.user.findUniqueOrThrow>>>;
const ids = Object.values(users).map((u) => u.id);
const workplaceId = users.anil.workplaceId!;

if (process.argv[2] === "remove") {
  const range = { gte: dateColumn(FIRST), lte: dateColumn(LAST_FILL) };
  const requests = await db.leaveRequest.findMany({ where: { userId: { in: ids }, startDate: range }, select: { id: true } });
  const r = await db.$transaction([
    db.compOff.deleteMany({ where: { userId: { in: ids }, earnedOn: range } }),
    db.leaveLedgerEntry.deleteMany({
      where: { userId: { in: ids }, OR: [{ period: "2026-09" }, { requestId: { in: requests.map((x) => x.id) } }] },
    }),
    db.leaveRequest.deleteMany({ where: { id: { in: requests.map((x) => x.id) } } }),
    db.correctionRequest.deleteMany({ where: { userId: { in: ids }, workDate: range } }),
    db.workNote.deleteMany({ where: { userId: { in: ids }, workDate: range } }),
    db.attendanceSession.deleteMany({ where: { userId: { in: ids }, workDate: range } }),
    db.salaryRun.deleteMany({ where: { workplaceId, month: "2026-09" } }),
    db.notification.deleteMany({ where: { userId: { in: ids }, type: { in: ["payslip_ready", "comp_off_earned"] } } }),
    db.user.updateMany({ where: { id: { in: ids } }, data: { joinedOn: null, salaryPaise: null } }),
  ]);
  console.log("Removed:", r.map((x) => ("count" in x ? x.count : 0)).join(" / "));
  await db.$disconnect();
  process.exit(0);
}

const already = await db.attendanceSession.count({ where: { userId: { in: ids }, workDate: { gte: dateColumn(FIRST), lte: dateColumn("2026-09-30") } } });
if (already) throw new Error("September already has demo data — run `remove` first.");

const schedule = await scheduleFor(workplaceId, FIRST);
const holidays = new Set(
  (await db.holiday.findMany({ where: { workplaceId, date: { gte: dateColumn(FIRST), lte: dateColumn(LAST_FILL) } } })).map((h) => dateString(h.date)),
);
const isWorkday = (d: string) => !schedule.weeklyOff.includes(new Date(`${d}T00:00:00Z`).getUTCDay()) && !holidays.has(d);
const types = Object.fromEntries((await db.leaveType.findMany({ where: { workplaceId } })).map((t) => [t.code, t]));

// ---------- who they are
const profile: Record<Who, { joinedOn: string; salary: number }> = {
  anil: { joinedOn: "2026-09-01", salary: 18_000 },
  bhavna: { joinedOn: "2026-09-01", salary: 15_000 },
  chetan: { joinedOn: "2026-09-01", salary: 21_000 },
  demo: { joinedOn: "2026-09-01", salary: 12_000 },
  divya: { joinedOn: "2026-09-16", salary: 25_000 },
};
for (const [k, p] of Object.entries(profile) as [Who, (typeof profile)[Who]][]) {
  await db.user.update({ where: { id: users[k].id }, data: { joinedOn: dateColumn(p.joinedOn), salaryPaise: p.salary * 100 } });
}

// ---------- attendance
type Day = { in: string; out: string; night?: boolean };
const sessions: Prisma.AttendanceSessionCreateManyInput[] = [];
function put(who: Who, date: string, d: Day) {
  const checkInAt = instantInWorkDay(date, d.in, schedule.dayCutoff);
  const checkOutAt = checkOutInstantInWorkDay(date, d.out, schedule.dayCutoff);
  const inFlags = checkInFlags(checkInAt, schedule);
  // Night shifts and Sundays have no "left early".
  const outFlags = d.night || inFlags.includes("sunday") ? [] : checkOutFlags(checkOutAt, schedule);
  const flags = [...new Set([...inFlags, ...outFlags])];
  sessions.push({
    userId: users[who].id,
    workplaceId,
    workDate: dateColumn(date),
    checkInAt,
    checkInSource: "STAFF",
    checkOutAt,
    checkOutSource: "STAFF",
    nightShift: Boolean(d.night),
    nightShiftSetBy: d.night ? "STAFF" : null,
    nightPayPaise: nightPayPaise(checkOutAt, schedule, { nightShift: Boolean(d.night), verified: true }),
    flags,
  });
}
/** A normal, on-time day with a little variety in the minutes. */
const normal = (date: string, seed: number): Day => {
  const n = Number(date.slice(8)) * 7 + seed * 5;
  return { in: `08:${String(48 + (n % 12)).padStart(2, "0")}`, out: `18:${String((n * 3) % 20).padStart(2, "0")}` };
};

const sept = eachDate(FIRST, "2026-09-30");
// Anil: every day, three night shifts (₹120 / ₹200 / ₹300 tiers) and a Sunday worked (earns a comp-off).
const anilNights: Record<string, string> = { "2026-09-10": "23:00", "2026-09-17": "00:15", "2026-09-24": "02:00" };
for (const d of sept) {
  if (d === "2026-09-20") put("anil", d, { in: "09:00", out: "15:00" });
  else if (isWorkday(d)) put("anil", d, anilNights[d] ? { in: "09:02", out: anilNights[d]!, night: true } : normal(d, 1));
}
// Bhavna: 4 late marks, CL on 11 Sep, SL 28–29 Sep, one half day (came at 1:30 pm).
const bhavnaLate: Record<string, string> = { "2026-09-02": "09:45", "2026-09-08": "09:52", "2026-09-16": "10:05", "2026-09-22": "09:40" };
for (const d of sept) {
  if (!isWorkday(d) || ["2026-09-11", "2026-09-28", "2026-09-29"].includes(d)) continue;
  if (d === "2026-09-25") put("bhavna", d, { in: "13:30", out: "18:05" });
  else put("bhavna", d, bhavnaLate[d] ? { in: bhavnaLate[d]!, out: "18:10" } : normal(d, 2));
}
// Chetan: absent 3 and 18 Sep, unpaid leave 9–10 Sep, left early three times.
for (const d of sept) {
  if (!isWorkday(d) || ["2026-09-03", "2026-09-18", "2026-09-09", "2026-09-10"].includes(d)) continue;
  put("chetan", d, ["2026-09-07", "2026-09-15", "2026-09-23"].includes(d) ? { in: "08:58", out: "17:15" } : normal(d, 3));
}
// Demo Staff: one late, a late day the admin corrects (21 Sep), half-day leave + afternoon on 29 Sep.
// 8 and 15 Sep are left empty for the admin's manual entries.
for (const d of sept) {
  if (!isWorkday(d) || ["2026-09-08", "2026-09-15"].includes(d)) continue;
  if (d === "2026-09-03") put("demo", d, { in: "09:40", out: "18:05" });
  else if (d === "2026-09-21") put("demo", d, { in: "10:10", out: "18:05" });
  else if (d === "2026-09-29") put("demo", d, { in: "13:45", out: "18:10" });
  else put("demo", d, normal(d, 4));
}
// Divya: joined 16 Sep; absent 25 Sep.
for (const d of sept) if (d >= "2026-09-16" && d !== "2026-09-25" && isWorkday(d)) put("divya", d, normal(d, 5));
// 1–24 Oct: ordinary days for everyone, so October isn't full of absences now that they joined in September.
for (const d of eachDate("2026-10-01", LAST_FILL)) {
  if (!isWorkday(d)) continue;
  (Object.keys(PHONES) as Who[]).forEach((who, i) => put(who, d, normal(d, i)));
}
await db.attendanceSession.createMany({ data: sessions });

// ---------- leave: September credit, then approved requests
const credit = new Date("2026-09-01T00:05:00+05:30");
await db.leaveLedgerEntry.createMany({
  data: ids.flatMap((userId) =>
    Object.values(types)
      .filter((t) => t.balanceKind === "LEDGER" && t.monthlyCredit > 0)
      .map((t) => ({ userId, leaveTypeId: t.id, kind: "MONTHLY_CREDIT" as const, period: "2026-09", days: t.monthlyCredit, createdAt: credit })),
  ),
  skipDuplicates: true,
});
async function leave(who: Who, code: string, start: string, end: string, days: number, reason: string, halfDay: "FIRST" | null = null) {
  const t = types[code]!;
  const paid = t.paid ? days : 0;
  const asked = ist(addDays(start, -3), "11:00");
  const r = await db.leaveRequest.create({
    data: {
      userId: users[who].id,
      workplaceId,
      leaveTypeId: t.id,
      startDate: dateColumn(start),
      endDate: dateColumn(end),
      halfDay,
      days,
      paidDays: paid,
      unpaidDays: days - paid,
      reason,
      status: "APPROVED",
      decidedAt: ist(addDays(start, -2), "10:30"),
      createdAt: asked,
    },
  });
  if (paid > 0 && t.balanceKind === "LEDGER") {
    await db.leaveLedgerEntry.create({
      data: { userId: users[who].id, leaveTypeId: t.id, kind: "LEAVE_TAKEN", days: -paid, requestId: r.id, createdAt: ist(addDays(start, -2), "10:30") },
    });
  }
}
await leave("bhavna", "CL", "2026-09-11", "2026-09-11", 1, "Sister's engagement");
await leave("bhavna", "SL", "2026-09-28", "2026-09-29", 2, "Fever, doctor advised rest");
await leave("chetan", "UNPAID", "2026-09-09", "2026-09-10", 2, "Going to native village");
await leave("demo", "CL", "2026-09-29", "2026-09-29", 0.5, "Bank work in the morning", "FIRST");

// ---------- a correction waiting for the admin (approved in the app)
await db.correctionRequest.create({
  data: {
    userId: users.demo.id,
    workplaceId,
    workDate: dateColumn("2026-09-21"),
    requestedCheckIn: instantInWorkDay("2026-09-21", "09:10", schedule.dayCutoff),
    reason: "The gate scanner was not working, I reached at 9:10",
    createdAt: ist("2026-09-21", "18:20"),
  },
});

// ---------- what they were working on
const notes: [Who, string, string][] = [
  ["anil", "2026-09-10", "Setting stones on the bridal necklace — staying late to finish"],
  ["anil", "2026-09-17", "Diamond setting for the Mehta order"],
  ["anil", "2026-09-20", "Sunday: finishing the Ganesh pendant order"],
  ["anil", "2026-09-24", "Bridal set final setting, delivery tomorrow"],
  ["bhavna", "2026-09-16", "Polishing gold bangles (24 pcs)"],
  ["chetan", "2026-09-07", "Casting rings batch #14"],
  ["divya", "2026-09-16", "First day — learning the CAD templates"],
  ["divya", "2026-09-22", "Designing the Diwali earring collection"],
  ["demo", "2026-09-29", "Afternoon: polishing chains"],
];
await db.workNote.createMany({ data: notes.map(([who, d, text]) => ({ userId: users[who].id, workDate: dateColumn(d), text })) });

await applyCompOffs(new Date());
console.log(`Created ${sessions.length} days of attendance, 4 leave requests, 1 correction to approve, ${notes.length} work notes.`);
await db.$disconnect();
