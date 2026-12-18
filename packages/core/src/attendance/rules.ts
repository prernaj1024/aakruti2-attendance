import {
  clockToWorkDayMinutes,
  dayOfWeek,
  instantInWorkDay,
  workDateOf,
  workDayMinutesOf,
} from "./time";

/** Shift rules for one workplace (times are "HH:MM", IST). See PLAN.md §3–4. */
export type Schedule = {
  shiftStart: string;
  shiftEnd: string;
  lateGraceMinutes: number;
  earliestCheckIn: string;
  halfDayLine: string;
  autoCheckoutAt: string;
  nightStart: string;
  dayCutoff: string;
  breaks: { start: string; end: string }[];
  /** Highest tier reached by the check-out time is paid. */
  nightPayTiers: { from: string; paise: number }[];
  /** 0 = Sunday … 6 = Saturday */
  weeklyOff: number[];
};

export const DEFAULT_SCHEDULE: Schedule = {
  shiftStart: "09:00",
  shiftEnd: "18:00",
  lateGraceMinutes: 30,
  earliestCheckIn: "08:00",
  halfDayLine: "13:00",
  autoCheckoutAt: "18:20",
  nightStart: "19:00",
  dayCutoff: "02:00",
  breaks: [
    { start: "13:00", end: "14:00" },
    { start: "16:30", end: "16:45" },
  ],
  nightPayTiers: [
    { from: "22:00", paise: 12_000 },
    { from: "23:30", paise: 20_000 },
    { from: "01:30", paise: 30_000 },
  ],
  weeklyOff: [0],
};

export type AttendanceFlag =
  | "late"
  | "early_leave"
  | "half_day"
  | "sunday"
  | "auto_checkout"
  | "weak_gps"
  | "manual";

const wm = (instant: Date, s: Schedule) => workDayMinutesOf(instant, s.dayCutoff);
const cm = (hhmm: string, s: Schedule) => clockToWorkDayMinutes(hhmm, s.dayCutoff);
/** Work-day minutes of a check-out: exactly at the cut-off (2:00 am) is the END of the day, not its start. */
const outMinute = (checkOut: Date, s: Schedule) => wm(checkOut, s) || 1440;

export function workDate(instant: Date, s: Schedule): string {
  return workDateOf(instant, s.dayCutoff);
}

export function isWeeklyOff(date: string, s: Schedule): boolean {
  return s.weeklyOff.includes(dayOfWeek(date));
}

/** Check-in is refused between the cut-off (02:00) and the earliest check-in (08:00). */
export function canCheckInAt(instant: Date, s: Schedule): boolean {
  return wm(instant, s) >= cm(s.earliestCheckIn, s);
}

/** Flags decided at check-in time. */
export function checkInFlags(instant: Date, s: Schedule): AttendanceFlag[] {
  const flags: AttendanceFlag[] = [];
  const minute = wm(instant, s);
  if (isWeeklyOff(workDate(instant, s), s)) flags.push("sunday");
  if (minute >= cm(s.halfDayLine, s)) flags.push("half_day");
  else if (minute > cm(s.shiftStart, s) + s.lateGraceMinutes) flags.push("late");
  return flags;
}

/** Flags decided at check-out time (for a normal, non-auto check-out). */
export function checkOutFlags(checkOut: Date, s: Schedule): AttendanceFlag[] {
  const minute = outMinute(checkOut, s);
  if (minute < cm(s.halfDayLine, s)) return ["half_day"];
  if (minute < cm(s.shiftEnd, s)) return ["early_leave"];
  return [];
}

/** Minutes worked between two instants, not counting the fixed breaks. */
export function workedMinutes(checkIn: Date, checkOut: Date, s: Schedule): number {
  if (checkOut <= checkIn) return 0;
  const date = workDate(checkIn, s);
  let total = (checkOut.getTime() - checkIn.getTime()) / 60_000;
  for (const b of s.breaks) {
    const bStart = instantInWorkDay(date, b.start, s.dayCutoff).getTime();
    const bEnd = instantInWorkDay(date, b.end, s.dayCutoff).getTime();
    const overlap = Math.min(checkOut.getTime(), bEnd) - Math.max(checkIn.getTime(), bStart);
    if (overlap > 0) total -= overlap / 60_000;
  }
  return Math.max(0, Math.floor(total));
}

/** Net working minutes of a full shift (9:00–6:00 minus breaks = 465). */
export function fullShiftMinutes(s: Schedule): number {
  const date = "2000-01-03";
  return workedMinutes(instantInWorkDay(date, s.shiftStart, s.dayCutoff), instantInWorkDay(date, s.shiftEnd, s.dayCutoff), s);
}

/**
 * Night pay for a verified check-out: the highest tier whose start time was
 * reached. Nothing without night shift, and nothing for auto check-outs.
 */
export function nightPayPaise(checkOut: Date, s: Schedule, opts: { nightShift: boolean; verified: boolean }): number {
  if (!opts.nightShift || !opts.verified) return 0;
  const minute = outMinute(checkOut, s);
  let pay = 0;
  for (const tier of s.nightPayTiers) {
    if (minute >= cm(tier.from, s)) pay = Math.max(pay, tier.paise);
  }
  return pay;
}

export type AutoCheckout = { closeAt: Date; recordAs: Date } | null;

/**
 * Should an open session be closed automatically now?
 * - Normal day: after the auto check-out time (18:20), recorded as shift end (18:00).
 * - Night shift: once the work day is over (02:00), recorded at the cut-off.
 * - A session from an earlier work day is always closed.
 */
export function autoCheckoutFor(
  session: { workDate: string; nightShift: boolean },
  now: Date,
  s: Schedule,
): AutoCheckout {
  const today = workDate(now, s);
  const dayOver = today > session.workDate;
  if (session.nightShift) {
    if (!dayOver) return null;
    const cutoff = instantInWorkDay(session.workDate, s.dayCutoff, s.dayCutoff);
    const end = new Date(cutoff.getTime() + 24 * 60 * 60_000);
    return { closeAt: end, recordAs: end };
  }
  const autoAt = instantInWorkDay(session.workDate, s.autoCheckoutAt, s.dayCutoff);
  if (!dayOver && now < autoAt) return null;
  return { closeAt: autoAt, recordAs: instantInWorkDay(session.workDate, s.shiftEnd, s.dayCutoff) };
}

/** Is night shift still allowed to be switched on (before the auto check-out time)? */
export function canToggleNightShift(now: Date, s: Schedule): boolean {
  return wm(now, s) < cm(s.autoCheckoutAt, s);
}
