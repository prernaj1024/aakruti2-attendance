import { describe, expect, it } from "vitest";
import { canClub, clubbingConflict, leaveDates, leaveDayCount, splitPaid, type DayContext } from "../leave/index";
import { calculateSalary, type SalaryFacts } from "./index";

// October 2026: 1st is a Thursday; Sundays are 4, 11, 18, 25.
const ctx: DayContext = { weeklyOff: [0], holidays: new Set(["2026-10-20"]) };

const base: SalaryFacts = {
  month: "2026-10",
  monthlySalaryPaise: 15_000_00,
  joinedOn: null,
  leftOn: null,
  countUntil: "2026-10-31",
  weeklyOff: [0],
  holidays: [],
  sessions: [],
  leaves: [],
  adjustmentPaise: 0,
};

/** A session on every working day of October except the given dates. */
function fullMonth(except: string[] = [], flags: Record<string, string[]> = {}, night: Record<string, number> = {}) {
  const sessions: SalaryFacts["sessions"] = [];
  for (let d = 1; d <= 31; d++) {
    const date = `2026-10-${String(d).padStart(2, "0")}`;
    if (new Date(`${date}T00:00:00Z`).getUTCDay() === 0 || except.includes(date)) continue;
    sessions.push({ workDate: date, flags: flags[date] ?? [], nightPayPaise: night[date] ?? 0 });
  }
  return sessions;
}

describe("leave days", () => {
  it("skips Sundays and holidays inside the range (no sandwich rule)", () => {
    // Sat 17 → Wed 21: Sun 18 and holiday Tue 20 are not leave.
    expect(leaveDates("2026-10-17", "2026-10-21", ctx)).toEqual(["2026-10-17", "2026-10-19", "2026-10-21"]);
    expect(leaveDayCount("2026-10-17", "2026-10-21", null, ctx)).toBe(3);
  });

  it("counts a half day as 0.5, and a Sunday alone as nothing", () => {
    expect(leaveDayCount("2026-10-19", "2026-10-19", "FIRST", ctx)).toBe(0.5);
    expect(leaveDayCount("2026-10-18", "2026-10-18", null, ctx)).toBe(0);
  });

  it("splits leave beyond the balance into unpaid", () => {
    expect(splitPaid(3, 2)).toEqual({ paidDays: 2, unpaidDays: 1 });
    expect(splitPaid(1, 5)).toEqual({ paidDays: 1, unpaidDays: 0 });
    expect(splitPaid(2, -1)).toEqual({ paidDays: 0, unpaidDays: 2 });
    expect(splitPaid(0.5, 0.5)).toEqual({ paidDays: 0.5, unpaidDays: 0 });
  });
});

describe("anti-clubbing", () => {
  const CL = { code: "CL", clubbingRestricted: true, clubbableWith: [] };
  const SL = { code: "SL", clubbingRestricted: false, clubbableWith: [] };
  const CO = { code: "COMP_OFF", clubbingRestricted: false, clubbableWith: [] };

  it("CL can't be joined to another type, but the same type and unrestricted pairs can", () => {
    expect(canClub(CL, SL)).toBe(false);
    expect(canClub(SL, CL)).toBe(false);
    expect(canClub(CL, CL)).toBe(true);
    expect(canClub(SL, CO)).toBe(true);
    expect(canClub({ ...CL, clubbableWith: ["SL"] }, SL)).toBe(true);
  });

  it("treats leave across a Sunday or holiday as back-to-back", () => {
    // SL Mon 19; CL asked for Wed 21 — Tue 20 is a holiday, so they touch.
    const existing = [{ start: "2026-10-19", end: "2026-10-19", type: SL }];
    expect(clubbingConflict({ start: "2026-10-21", end: "2026-10-21", type: CL }, existing, ctx)).toBe(existing[0]);
    // SL Fri 16, CL Mon 19 — Sat 17 is a working day in between, so no conflict.
    const friday = [{ start: "2026-10-16", end: "2026-10-16", type: SL }];
    expect(clubbingConflict({ start: "2026-10-19", end: "2026-10-19", type: CL }, friday, ctx)).toBeNull();
    // SL Sat 17, CL Mon 19 — only Sunday between: conflict.
    const saturday = [{ start: "2026-10-17", end: "2026-10-17", type: SL }];
    expect(clubbingConflict({ start: "2026-10-19", end: "2026-10-19", type: CL }, saturday, ctx)).toBe(saturday[0]);
  });
});

describe("salary", () => {
  it("pays the full salary for a full month with Sundays off", () => {
    const r = calculateSalary({ ...base, sessions: fullMonth() });
    expect(r.dailyRatePaise).toBe(500_00);
    expect(r.workedDays).toBe(27);
    expect(r.weeklyOffDays).toBe(4);
    expect(r.deductionPaise).toBe(0);
    expect(r.netPaise).toBe(15_000_00);
  });

  it("matches the PLAN.md example: 2 unpaid leave + 1 absent, night shifts 120+120+200+300 → ₹14,240", () => {
    const r = calculateSalary({
      ...base,
      sessions: fullMonth(
        ["2026-10-05", "2026-10-06", "2026-10-07"],
        {},
        { "2026-10-08": 120_00, "2026-10-09": 120_00, "2026-10-12": 200_00, "2026-10-13": 300_00 },
      ),
      leaves: [{ dates: ["2026-10-05", "2026-10-06"], halfDay: false, paidDays: 0 }],
    });
    expect(r.unpaidLeaveDays).toBe(2);
    expect(r.absentDays).toBe(1);
    expect(r.deductionPaise).toBe(1_500_00);
    expect(r.nightPayPaise).toBe(740_00);
    expect(r.nightShifts).toBe(4);
    expect(r.netPaise).toBe(14_240_00);
  });

  it("doesn't deduct paid leave or holidays", () => {
    const r = calculateSalary({
      ...base,
      holidays: ["2026-10-20"],
      sessions: fullMonth(["2026-10-20", "2026-10-21", "2026-10-22"]),
      leaves: [{ dates: ["2026-10-21", "2026-10-22"], halfDay: false, paidDays: 2 }],
    });
    expect(r.holidayDays).toBe(1);
    expect(r.paidLeaveDays).toBe(2);
    expect(r.netPaise).toBe(15_000_00);
  });

  it("deducts ½ day per 3 late marks and per 3 early leaves, counted separately", () => {
    const flags = {
      "2026-10-01": ["late"],
      "2026-10-02": ["late"],
      "2026-10-03": ["late"],
      "2026-10-05": ["early_leave"],
      "2026-10-06": ["early_leave"],
    };
    const r = calculateSalary({ ...base, sessions: fullMonth([], flags) });
    expect(r.lateDeductionDays).toBe(0.5);
    expect(r.earlyDeductionDays).toBe(0);
    expect(r.deductionPaise).toBe(250_00);
  });

  it("deducts a half day unless half-day leave covers it", () => {
    const flags = { "2026-10-01": ["half_day"], "2026-10-02": ["half_day"] };
    const r = calculateSalary({
      ...base,
      sessions: fullMonth([], flags),
      leaves: [{ dates: ["2026-10-02"], halfDay: true, paidDays: 0.5 }],
    });
    expect(r.halfDaysUncovered).toBe(0.5);
    expect(r.paidLeaveDays).toBe(0.5);
    expect(r.deductionPaise).toBe(250_00);
  });

  it("counts Sunday work separately and never as a deduction", () => {
    const sessions = [...fullMonth(), { workDate: "2026-10-04", flags: ["sunday", "late"], nightPayPaise: 0 }];
    const r = calculateSalary({ ...base, sessions });
    expect(r.sundayWorkDays).toBe(1);
    expect(r.lateMarks).toBe(0);
    expect(r.netPaise).toBe(15_000_00);
  });

  it("pays from the joining date at the same ÷30 rate", () => {
    const r = calculateSalary({ ...base, joinedOn: "2026-10-22", sessions: fullMonth() });
    expect(r.employedDays).toBe(10);
    expect(r.basePaise).toBe(5_000_00);
    expect(r.netPaise).toBe(5_000_00);
  });

  it("doesn't judge days after countUntil (month in progress)", () => {
    const r = calculateSalary({ ...base, countUntil: "2026-10-10", sessions: fullMonth().filter((s) => s.workDate <= "2026-10-08") });
    expect(r.absentDays).toBe(2); // 9th and 10th
    expect(r.deductionPaise).toBe(1_000_00);
  });

  it("adds manual adjustments and rounds to whole rupees", () => {
    const r = calculateSalary({ ...base, monthlySalaryPaise: 14_999_00, sessions: fullMonth(["2026-10-01"]), adjustmentPaise: 500_00 });
    // rate 499.966… → deduction ₹499.97 → 14,999 − 499.97 + 500 = 14,999.03 → ₹14,999
    expect(r.netPaise).toBe(14_999_00);
  });
});
