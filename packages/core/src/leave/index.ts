import { z } from "zod";
import { addDays, DATE_RE, eachDate, weekdayOf } from "../calendar";

/**
 * Leave rules (PLAN.md §6):
 * - Sundays and festival holidays inside a leave are never counted (no sandwich rule).
 * - A restricted type (CL by default) can't be taken back-to-back with another type
 *   unless that type is in its `clubbableWith` list.
 * - Leave beyond the available balance is unpaid.
 */

export type DayContext = { weeklyOff: number[]; holidays: ReadonlySet<string> };

export const isDayOff = (date: string, ctx: DayContext) => ctx.weeklyOff.includes(weekdayOf(date)) || ctx.holidays.has(date);

/** Working dates inside a range (Sundays and holidays left out). */
export function leaveDates(start: string, end: string, ctx: DayContext): string[] {
  return eachDate(start, end).filter((d) => !isDayOff(d, ctx));
}

export function leaveDayCount(start: string, end: string, halfDay: HalfDay | null | undefined, ctx: DayContext): number {
  const n = leaveDates(start, end, ctx).length;
  return halfDay ? Math.min(n, 0.5) : n;
}

/** The working day just before / after a date (skipping Sundays and holidays). */
export function previousWorkingDay(date: string, ctx: DayContext): string {
  let d = addDays(date, -1);
  for (let i = 0; i < 60 && isDayOff(d, ctx); i++) d = addDays(d, -1);
  return d;
}

export function nextWorkingDay(date: string, ctx: DayContext): string {
  let d = addDays(date, 1);
  for (let i = 0; i < 60 && isDayOff(d, ctx); i++) d = addDays(d, 1);
  return d;
}

export type ClubbingRule = { code: string; clubbingRestricted: boolean; clubbableWith: string[] };

/** May these two types be taken back-to-back? Same type always may. */
export function canClub(a: ClubbingRule, b: ClubbingRule): boolean {
  if (a.code === b.code) return true;
  const aOk = !a.clubbingRestricted || a.clubbableWith.includes(b.code);
  const bOk = !b.clubbingRestricted || b.clubbableWith.includes(a.code);
  return aOk && bOk;
}

type Span = { start: string; end: string };

export const overlaps = (a: Span, b: Span) => a.start <= b.end && b.start <= a.end;

/** True if b ends on the working day before a starts, or starts on the working day after a ends. */
export function adjacent(a: Span, b: Span, ctx: DayContext): boolean {
  return b.end === previousWorkingDay(a.start, ctx) || b.start === nextWorkingDay(a.end, ctx);
}

/**
 * The first existing leave that the new one may not be joined to, or null.
 * `existing` should be the person's pending + approved requests.
 */
export function clubbingConflict<T extends Span & { type: ClubbingRule }>(
  next: Span & { type: ClubbingRule },
  existing: T[],
  ctx: DayContext,
): T | null {
  return existing.find((e) => adjacent(next, e, ctx) && !canClub(next.type, e.type)) ?? null;
}

/** Covered by balance vs. beyond it (unpaid). Balance below zero counts as zero. */
export function splitPaid(days: number, available: number): { paidDays: number; unpaidDays: number } {
  const paidDays = Math.max(0, Math.min(days, Math.floor(Math.max(0, available) * 2) / 2));
  return { paidDays, unpaidDays: days - paidDays };
}

// ---------- API shapes ----------

export type HalfDay = "FIRST" | "SECOND";
export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type BalanceKind = "LEDGER" | "COMP_OFF" | "NONE";

const dateString = z.string().regex(DATE_RE, "invalid_date");

export const leaveApplySchema = z
  .object({
    leaveTypeId: z.uuid(),
    startDate: dateString,
    endDate: dateString,
    halfDay: z.enum(["FIRST", "SECOND"]).nullable().optional(),
    reason: z.string().trim().max(300).optional().or(z.literal("")),
  })
  .refine((v) => v.endDate >= v.startDate, { message: "invalid_range", path: ["endDate"] })
  .refine((v) => !v.halfDay || v.startDate === v.endDate, { message: "half_day_one_date", path: ["halfDay"] });
export type LeaveApplyInput = z.infer<typeof leaveApplySchema>;

export const decisionSchema = z.object({
  approve: z.boolean(),
  note: z.string().trim().max(300).optional().or(z.literal("")),
});

export const balanceAdjustSchema = z.object({
  leaveTypeId: z.uuid(),
  days: z.number().min(-60).max(60).refine((v) => v !== 0 && Number.isInteger(v * 2), "invalid_days"),
  note: z.string().trim().min(3, "note_required").max(200),
});

export const leaveTypeUpdateSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  nameHi: z.string().trim().max(40).optional().or(z.literal("")),
  monthlyCredit: z.number().min(0).max(10).optional(),
  carryForward: z.boolean().optional(),
  clubbingRestricted: z.boolean().optional(),
  clubbableWith: z.array(z.string().max(20)).max(10).optional(),
  active: z.boolean().optional(),
});

export const holidaySchema = z.object({
  date: dateString,
  name: z.string().trim().min(2, "invalid_name").max(60, "invalid_name"),
});

export type LeaveTypeView = {
  id: string;
  code: string;
  name: string;
  nameHi: string | null;
  balanceKind: BalanceKind;
  monthlyCredit: number;
  carryForward: boolean;
  paid: boolean;
  clubbingRestricted: boolean;
  clubbableWith: string[];
  active: boolean;
};

export type LeaveBalance = {
  type: LeaveTypeView;
  /** null for types without a balance (unpaid). */
  available: number | null;
  /** Pending requests already waiting on this balance. */
  pending: number;
  /** Comp-off only: earliest expiry dates of available days. */
  expiries?: string[];
};

export type LeaveRequestView = {
  id: string;
  user: { id: string; name: string };
  type: { id: string; code: string; name: string; nameHi: string | null };
  startDate: string;
  endDate: string;
  halfDay: HalfDay | null;
  days: number;
  paidDays: number;
  unpaidDays: number;
  reason: string | null;
  status: RequestStatus;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  /** Admin list: balance available now for this type (to warn before approving). */
  available?: number | null;
};

export type MyLeaveResponse = {
  balances: LeaveBalance[];
  requests: LeaveRequestView[];
  holidays: { date: string; name: string }[];
};

export type LeaveListResponse = {
  rows: LeaveRequestView[];
  total: number;
  page: number;
  pageSize: number;
  counts: { pending: number; approved: number; rejected: number };
};

export type HolidayView = { id: string; date: string; name: string; kind: "NATIONAL" | "FESTIVAL" };

/** GET /holidays?year= — the year's holidays, plus festivals to choose from. */
export type HolidayListResponse = {
  rows: HolidayView[];
  festivals: { date: string; name: string; nameHi: string; moon: boolean; isHoliday: boolean }[];
};

export { FESTIVALS, type Festival } from "./festivals";
