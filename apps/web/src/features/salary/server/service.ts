import "server-only";
import { addDays, monthEnd, monthStart } from "@aakruti/core/calendar";
import { leaveDates } from "@aakruti/core/leave";
import {
  calculateSalary,
  type PayslipSummary,
  type PayslipView,
  type SalaryBreakdown,
  type SalaryLineView,
  type SalaryRunResponse,
} from "@aakruti/core/salary";
import { db } from "@aakruti/db";
import { applyAutoCheckouts, dateString, notify, todayWorkDate } from "@aakruti/server";
import { monthFacts, startDate } from "@/features/attendance/server/month";
import { audit, staffWhere, workplaceIdOf } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";

const istDate = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);

/** Staff paid for this month: joined by its end, and active or deactivated during/after it. */
async function staffForMonth(workplaceId: string, month: string) {
  return db.user.findMany({
    where: {
      AND: [
        staffWhere(workplaceId),
        {
          OR: [
            { joinedOn: { lte: new Date(`${monthEnd(month)}T00:00:00Z`) } },
            { joinedOn: null, createdAt: { lt: new Date(`${addDays(monthEnd(month), 1)}T00:00:00+05:30`) } },
          ],
        },
        { OR: [{ status: "ACTIVE" }, { deactivatedAt: { gte: new Date(`${monthStart(month)}T00:00:00+05:30`) } }] },
      ],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, designation: true, joinedOn: true, createdAt: true, deactivatedAt: true, status: true, salaryPaise: true },
  });
}

/** Works the month out from attendance, leave and holidays (used while the month is open). */
async function computeLines(workplaceId: string, month: string, runId: string | null): Promise<SalaryLineView[]> {
  const today = todayWorkDate();
  if (month > today.slice(0, 7)) throw new AppError("month_in_future", 422);
  await applyAutoCheckouts({ workplaceId });
  const staff = await staffForMonth(workplaceId, month);
  const facts = await monthFacts(
    workplaceId,
    staff.map((s) => s.id),
    month,
  );
  const adjustments = runId ? await db.salaryAdjustment.findMany({ where: { runId }, orderBy: { createdAt: "asc" } }) : [];
  // The current month is judged up to yesterday — today isn't over.
  const countUntil = month === today.slice(0, 7) ? addDays(today, -1) : monthEnd(month);

  return staff.map((s) => {
    const mine = adjustments.filter((a) => a.userId === s.id);
    const breakdown =
      s.salaryPaise === null
        ? null
        : calculateSalary({
            month,
            monthlySalaryPaise: s.salaryPaise,
            joinedOn: startDate(s),
            leftOn: s.status === "INACTIVE" && s.deactivatedAt ? istDate(s.deactivatedAt) : null,
            countUntil,
            weeklyOff: facts.schedule.weeklyOff,
            holidays: [...facts.holidayMap.keys()],
            sessions: facts.sessions
              .filter((x) => x.userId === s.id)
              .map((x) => ({ workDate: dateString(x.workDate), flags: x.flags, nightPayPaise: x.nightPayPaise })),
            leaves: facts.leaves
              .filter((l) => l.userId === s.id)
              .map((l) => ({ dates: leaveDates(l.startDate, l.endDate, facts.ctx), halfDay: l.halfDay, paidDays: l.paidDays })),
            adjustmentPaise: mine.reduce((sum, a) => sum + a.amountPaise, 0),
          });
    return {
      userId: s.id,
      name: s.name,
      designation: s.designation,
      breakdown,
      adjustments: mine.map((a) => ({ id: a.id, amountPaise: a.amountPaise, note: a.note, createdAt: a.createdAt.toISOString() })),
    };
  });
}

function totals(lines: SalaryLineView[]): SalaryRunResponse["totals"] {
  const paid = lines.filter((l) => l.breakdown);
  return {
    net: paid.reduce((s, l) => s + l.breakdown!.netPaise, 0),
    night: paid.reduce((s, l) => s + l.breakdown!.nightPayPaise, 0),
    deductions: paid.reduce((s, l) => s + l.breakdown!.deductionPaise, 0),
    staff: lines.length,
    missingSalary: lines.length - paid.length,
  };
}

export async function salaryRun(adminId: string, month: string): Promise<SalaryRunResponse> {
  const workplaceId = await workplaceIdOf(adminId);
  const run = await db.salaryRun.findUnique({ where: { workplaceId_month: { workplaceId, month } } });

  if (run?.status === "LOCKED") {
    const lines = await db.salaryLine.findMany({
      where: { runId: run.id },
      include: { user: { select: { name: true, designation: true } } },
      orderBy: { user: { name: "asc" } },
    });
    const adjustments = await db.salaryAdjustment.findMany({ where: { runId: run.id } });
    const views = lines.map<SalaryLineView>((l) => ({
      userId: l.userId,
      name: l.user.name,
      designation: l.user.designation,
      breakdown: l.breakdown as SalaryBreakdown,
      adjustments: adjustments
        .filter((a) => a.userId === l.userId)
        .map((a) => ({ id: a.id, amountPaise: a.amountPaise, note: a.note, createdAt: a.createdAt.toISOString() })),
    }));
    return { month, status: "LOCKED", lockedAt: run.lockedAt?.toISOString() ?? null, inProgress: false, totals: totals(views), lines: views };
  }

  const lines = await computeLines(workplaceId, month, run?.id ?? null);
  return {
    month,
    status: run ? "DRAFT" : "NOT_STARTED",
    lockedAt: null,
    inProgress: month === todayWorkDate().slice(0, 7),
    totals: totals(lines),
    lines,
  };
}

async function openRun(workplaceId: string, month: string) {
  const run = await db.salaryRun.upsert({
    where: { workplaceId_month: { workplaceId, month } },
    update: {},
    create: { workplaceId, month },
  });
  if (run.status === "LOCKED") throw new AppError("month_locked", 409, { month });
  return run;
}

export async function addAdjustment(
  adminId: string,
  month: string,
  input: { userId: string; amountRupees: number; note: string },
  ip: string | null,
) {
  const workplaceId = await workplaceIdOf(adminId);
  if (month > todayWorkDate().slice(0, 7)) throw new AppError("month_in_future", 422);
  const staff = await db.user.findFirst({ where: { id: input.userId, ...staffWhere(workplaceId) } });
  if (!staff) throw new AppError("not_found", 404);
  const run = await openRun(workplaceId, month);
  const amountPaise = Math.round(input.amountRupees * 100);
  const created = await db.salaryAdjustment.create({
    data: { runId: run.id, userId: input.userId, amountPaise, note: input.note, createdById: adminId },
  });
  await audit({ actorId: adminId, action: "salary.adjust", entityType: "salary_run", entityId: run.id, after: { month, userId: input.userId, amountPaise, note: input.note }, ipAddress: ip });
  return { id: created.id };
}

/** One bonus / deduction for each of the chosen staff, in one go. */
export async function addAdjustments(
  adminId: string,
  month: string,
  input: { userIds: string[]; amountRupees: number; note: string },
  ip: string | null,
) {
  const workplaceId = await workplaceIdOf(adminId);
  if (month > todayWorkDate().slice(0, 7)) throw new AppError("month_in_future", 422);
  const ids = [...new Set(input.userIds)];
  const staff = await db.user.findMany({ where: { AND: [{ id: { in: ids } }, staffWhere(workplaceId)] }, select: { id: true } });
  if (staff.length !== ids.length) throw new AppError("not_found", 404);
  const run = await openRun(workplaceId, month);
  const amountPaise = Math.round(input.amountRupees * 100);
  const created = await db.salaryAdjustment.createMany({
    data: ids.map((userId) => ({ runId: run.id, userId, amountPaise, note: input.note, createdById: adminId })),
  });
  await audit({
    actorId: adminId,
    action: "salary.adjust_bulk",
    entityType: "salary_run",
    entityId: run.id,
    after: { month, userIds: ids, amountPaise, note: input.note },
    ipAddress: ip,
  });
  return { count: created.count };
}

export async function deleteAdjustment(adminId: string, id: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  const adj = await db.salaryAdjustment.findFirst({ where: { id, run: { workplaceId } }, include: { run: true } });
  if (!adj) throw new AppError("not_found", 404);
  if (adj.run.status === "LOCKED") throw new AppError("month_locked", 409, { month: adj.run.month });
  await db.salaryAdjustment.delete({ where: { id } });
  await audit({ actorId: adminId, action: "salary.adjust_delete", entityType: "salary_run", entityId: adj.runId, before: { userId: adj.userId, amountPaise: adj.amountPaise, note: adj.note }, ipAddress: ip });
}

/** Freezes the month: payslips are saved as they are now and nothing in the month can change. */
export async function lockMonth(adminId: string, month: string, ip: string | null) {
  const workplaceId = await workplaceIdOf(adminId);
  if (month >= todayWorkDate().slice(0, 7)) throw new AppError("month_not_over", 422);
  const run = await openRun(workplaceId, month);
  const lines = await computeLines(workplaceId, month, run.id);
  const missing = lines.filter((l) => !l.breakdown);
  if (missing.length) throw new AppError("salary_missing", 422, { names: missing.map((l) => l.name).join(", ") });

  await db.$transaction([
    db.salaryLine.deleteMany({ where: { runId: run.id } }),
    db.salaryLine.createMany({
      data: lines.map((l) => ({
        runId: run.id,
        userId: l.userId,
        monthlySalaryPaise: l.breakdown!.monthlySalaryPaise,
        basePaise: l.breakdown!.basePaise,
        deductionPaise: l.breakdown!.deductionPaise,
        nightPayPaise: l.breakdown!.nightPayPaise,
        adjustmentPaise: l.breakdown!.adjustmentPaise,
        netPaise: l.breakdown!.netPaise,
        breakdown: l.breakdown!,
      })),
    }),
    db.salaryRun.update({ where: { id: run.id }, data: { status: "LOCKED", lockedAt: new Date(), lockedById: adminId } }),
  ]);
  for (const l of lines) await notify(l.userId, "payslip_ready", { month }, { href: `/payslips/${month}`, dedupeKey: `payslip:${month}:${l.userId}` });
  await audit({
    actorId: adminId,
    action: "salary.lock",
    entityType: "salary_run",
    entityId: run.id,
    after: { month, staff: lines.length, netPaise: totals(lines).net },
    ipAddress: ip,
  });
}

// ---------- Payslips ----------

export async function myPayslips(userId: string): Promise<PayslipSummary[]> {
  const lines = await db.salaryLine.findMany({
    where: { userId, run: { status: "LOCKED" } },
    include: { run: { select: { month: true, lockedAt: true } } },
    orderBy: { run: { month: "desc" } },
  });
  return lines.map((l) => ({ month: l.run.month, netPaise: l.netPaise, lockedAt: l.run.lockedAt!.toISOString() }));
}

/** A locked payslip. Staff may only open their own; admins any in their workshop. */
export async function payslip(viewer: { userId: string; isAdmin: boolean }, staffId: string, month: string): Promise<PayslipView> {
  if (!viewer.isAdmin && viewer.userId !== staffId) throw new AppError("not_found", 404);
  const workplaceId = await workplaceIdOf(viewer.userId);
  const line = await db.salaryLine.findFirst({
    where: { userId: staffId, run: { workplaceId, month, status: "LOCKED" } },
    include: {
      run: { include: { workplace: { select: { name: true } } } },
      user: { select: { name: true, designation: true, phone: true, joinedOn: true } },
    },
  });
  if (!line) throw new AppError("not_found", 404);
  const adjustments = await db.salaryAdjustment.findMany({ where: { runId: line.runId, userId: staffId }, orderBy: { createdAt: "asc" } });
  return {
    month,
    workplaceName: line.run.workplace.name,
    staff: { ...line.user, joinedOn: line.user.joinedOn ? dateString(line.user.joinedOn) : null },
    breakdown: line.breakdown as SalaryBreakdown,
    adjustments: adjustments.map((a) => ({ amountPaise: a.amountPaise, note: a.note })),
    lockedAt: line.run.lockedAt!.toISOString(),
  };
}
