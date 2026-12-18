import { z } from "zod";
import { daysInMonth, eachDate, MONTH_RE, monthEnd, monthStart, weekdayOf } from "../calendar";

/**
 * Salary engine (PLAN.md §7). Pure: give it a month of facts, get the payslip numbers.
 *
 *   daily rate = monthly salary ÷ 30 (every month)
 *   salary     = base − deductions + night pay + adjustments
 *
 * Paid without deduction: worked days, Sundays, holidays, leave within balance.
 * Deducted (× daily rate): unpaid leave, absent days, half days not covered by
 * leave, ½ day per 3 late marks, ½ day per 3 early-leave marks.
 */

export type SalaryFacts = {
  month: string;
  monthlySalaryPaise: number;
  joinedOn: string | null;
  /** Last day employed (deactivated), if any. */
  leftOn: string | null;
  /** Days after this aren't judged yet (current month): no absences, no deductions. */
  countUntil: string;
  weeklyOff: number[];
  holidays: string[];
  sessions: { workDate: string; flags: string[]; nightPayPaise: number }[];
  /** Approved leave: its working dates in order and how many of them the balance covered. */
  leaves: { dates: string[]; halfDay: boolean; paidDays: number }[];
  adjustmentPaise: number;
};

export type SalaryBreakdown = {
  month: string;
  daysInMonth: number;
  employedDays: number;
  workedDays: number;
  weeklyOffDays: number;
  holidayDays: number;
  sundayWorkDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  halfDaysUncovered: number;
  lateMarks: number;
  earlyMarks: number;
  lateDeductionDays: number;
  earlyDeductionDays: number;
  deductionDays: number;
  nightShifts: number;
  monthlySalaryPaise: number;
  dailyRatePaise: number;
  basePaise: number;
  deductionPaise: number;
  nightPayPaise: number;
  adjustmentPaise: number;
  netPaise: number;
  /** Brought in from the old Excel records: only the money is known, not the days. */
  imported?: boolean;
  importNote?: string | null;
};

/** Per-date leave cover, paid first in date order. */
function leaveCover(leaves: SalaryFacts["leaves"]): Map<string, { paid: number; unpaid: number }> {
  const map = new Map<string, { paid: number; unpaid: number }>();
  for (const leave of leaves) {
    let paidLeft = leave.paidDays;
    for (const date of [...leave.dates].sort()) {
      const portion = leave.halfDay ? 0.5 : 1;
      const paid = Math.min(portion, paidLeft);
      paidLeft -= paid;
      const cur = map.get(date) ?? { paid: 0, unpaid: 0 };
      map.set(date, { paid: cur.paid + paid, unpaid: cur.unpaid + (portion - paid) });
    }
  }
  return map;
}

export function calculateSalary(f: SalaryFacts): SalaryBreakdown {
  const first = monthStart(f.month);
  const last = monthEnd(f.month);
  const from = f.joinedOn && f.joinedOn > first ? f.joinedOn : first;
  const to = f.leftOn && f.leftOn < last ? f.leftOn : last;
  const employed = from <= to ? eachDate(from, to) : [];

  const holidays = new Set(f.holidays);
  const sessions = new Map(f.sessions.map((s) => [s.workDate, s]));
  const cover = leaveCover(f.leaves);

  let workedDays = 0;
  let weeklyOffDays = 0;
  let holidayDays = 0;
  let sundayWorkDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let halfDaysUncovered = 0;
  let lateMarks = 0;
  let earlyMarks = 0;
  let nightPayPaise = 0;
  let nightShifts = 0;

  for (const date of employed) {
    const session = sessions.get(date);
    const off = f.weeklyOff.includes(weekdayOf(date));
    const holiday = holidays.has(date);
    if (session) {
      // Late / early marks only count on normal working days.
      if (!off && !holiday && session.flags.includes("late")) lateMarks++;
      if (!off && !holiday && session.flags.includes("early_leave")) earlyMarks++;
      if (session.nightPayPaise > 0) {
        nightPayPaise += session.nightPayPaise;
        nightShifts++;
      }
    }
    if (date > f.countUntil) continue;

    if (off || holiday) {
      if (holiday) holidayDays++;
      else weeklyOffDays++;
      if (session) sundayWorkDays++;
      continue;
    }

    const leave = cover.get(date) ?? { paid: 0, unpaid: 0 };
    const missing = session ? (session.flags.includes("half_day") ? 0.5 : 0) : 1;
    if (session) workedDays += 1 - missing;
    if (missing === 0) continue;

    const paid = Math.min(missing, leave.paid);
    const unpaid = Math.min(missing - paid, leave.unpaid);
    const uncovered = missing - paid - unpaid;
    paidLeaveDays += paid;
    unpaidLeaveDays += unpaid;
    if (session) halfDaysUncovered += uncovered;
    else absentDays += uncovered;
  }

  const lateDeductionDays = Math.floor(lateMarks / 3) * 0.5;
  const earlyDeductionDays = Math.floor(earlyMarks / 3) * 0.5;
  const deductionDays = unpaidLeaveDays + absentDays + halfDaysUncovered + lateDeductionDays + earlyDeductionDays;

  const dim = daysInMonth(f.month);
  const dailyRate = f.monthlySalaryPaise / 30;
  const basePaise =
    employed.length >= dim ? f.monthlySalaryPaise : Math.min(f.monthlySalaryPaise, Math.round(dailyRate * employed.length));
  const deductionPaise = Math.min(basePaise, Math.round(dailyRate * deductionDays));
  const raw = basePaise - deductionPaise + nightPayPaise + f.adjustmentPaise;
  // Paid in whole rupees.
  const netPaise = Math.round(raw / 100) * 100;

  return {
    month: f.month,
    daysInMonth: dim,
    employedDays: employed.length,
    workedDays,
    weeklyOffDays,
    holidayDays,
    sundayWorkDays,
    paidLeaveDays,
    unpaidLeaveDays,
    absentDays,
    halfDaysUncovered,
    lateMarks,
    earlyMarks,
    lateDeductionDays,
    earlyDeductionDays,
    deductionDays,
    nightShifts,
    monthlySalaryPaise: f.monthlySalaryPaise,
    dailyRatePaise: Math.round(dailyRate),
    basePaise,
    deductionPaise,
    nightPayPaise,
    adjustmentPaise: f.adjustmentPaise,
    netPaise,
  };
}

// ---------- API shapes ----------

export const monthSchema = z.string().regex(MONTH_RE, "invalid_month");

export const adjustmentSchema = z.object({
  userId: z.uuid(),
  /** Rupees; negative = deduction. */
  amountRupees: z.number().min(-1_000_000).max(1_000_000).refine((v) => v !== 0, "invalid_amount"),
  note: z.string().trim().min(3, "note_required").max(200),
});

/** Same bonus / deduction for several people at once. */
export const bulkAdjustmentSchema = adjustmentSchema.omit({ userId: true }).extend({
  userIds: z.array(z.uuid()).min(1, "pick_staff").max(500),
});

// ---------- Bulk import from Excel / CSV (records kept before the app) ----------

export const IMPORT_KINDS = ["staff", "attendance", "salary", "adjustments"] as const;
export type ImportKind = (typeof IMPORT_KINDS)[number];

/** What happened — or, on a preview, would happen — to one row of the uploaded sheet. */
export type ImportRow = {
  /** Row number in the sheet (as Excel shows it). */
  row: number;
  who: string;
  detail: string;
  status: "create" | "update" | "add" | "skip" | "error";
  /** Error / skip reason, translated by the app (with `params`). */
  code?: string;
  params?: Record<string, string | number>;
};

export type ImportResult = {
  kind: ImportKind;
  dryRun: boolean;
  total: number;
  /** Rows that are (or were) saved. */
  ready: number;
  /** Rows left out: problems and skips. */
  problems: number;
  /** Required columns the sheet doesn't have (nothing is read until they're there). */
  missingColumns: string[];
  rows: ImportRow[];
};

export type SalaryLineView = {
  userId: string;
  name: string;
  designation: string | null;
  /** null = no salary set yet (can't be paid until it is). */
  breakdown: SalaryBreakdown | null;
  adjustments: { id: string; amountPaise: number; note: string; createdAt: string }[];
};

export type SalaryRunResponse = {
  month: string;
  status: "DRAFT" | "LOCKED" | "NOT_STARTED";
  lockedAt: string | null;
  /** The month isn't over yet: days after today aren't counted. */
  inProgress: boolean;
  totals: { net: number; night: number; deductions: number; staff: number; missingSalary: number };
  lines: SalaryLineView[];
};

export type PayslipSummary = { month: string; netPaise: number; lockedAt: string };

export type PayslipView = {
  month: string;
  workplaceName: string;
  staff: { name: string; designation: string | null; phone: string | null; joinedOn: string | null };
  breakdown: SalaryBreakdown;
  adjustments: { amountPaise: number; note: string }[];
  lockedAt: string;
};
