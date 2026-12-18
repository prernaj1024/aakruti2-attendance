/**
 * Time helpers for attendance. India has no daylight saving, so IST is a fixed
 * UTC+05:30 — no timezone library needed.
 *
 * A "work day" runs from the cut-off (02:00) to the next cut-off, so someone
 * working until 1:30 am stays on the previous day. "Work-day minutes" count
 * from that cut-off: 02:00 → 0, 09:00 → 420, 22:00 → 1200, 01:30 → 1410.
 */

export const IST_OFFSET_MINUTES = 330;
const MINUTES_PER_DAY = 1440;

/** "HH:MM" → minutes since midnight. */
export function parseHHMM(value: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) throw new Error(`Invalid time "${value}" (expected HH:MM)`);
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) throw new Error(`Invalid time "${value}"`);
  return h * 60 + m;
}

/** Minutes since local (IST) midnight for an instant. */
export function localMinuteOfDay(instant: Date): number {
  const utcMinutes = Math.floor(instant.getTime() / 60_000);
  return (((utcMinutes + IST_OFFSET_MINUTES) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/** Converts a clock time to work-day minutes (0 at the cut-off). */
export function toWorkDayMinutes(minuteOfDay: number, cutoff: string): number {
  return (minuteOfDay - parseHHMM(cutoff) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

/** Work-day minutes of an instant. */
export function workDayMinutesOf(instant: Date, cutoff: string): number {
  return toWorkDayMinutes(localMinuteOfDay(instant), cutoff);
}

/** Work-day minutes of an "HH:MM" clock time. */
export function clockToWorkDayMinutes(hhmm: string, cutoff: string): number {
  return toWorkDayMinutes(parseHHMM(hhmm), cutoff);
}

/** The work day (YYYY-MM-DD, IST) an instant belongs to, with the cut-off applied. */
export function workDateOf(instant: Date, cutoff: string): string {
  const shifted = new Date(instant.getTime() + (IST_OFFSET_MINUTES - parseHHMM(cutoff)) * 60_000);
  return shifted.toISOString().slice(0, 10);
}

/** The instant a work day starts (its cut-off), e.g. 2026-10-26 → 2026-10-26 02:00 IST. */
export function workDayStart(workDate: string, cutoff: string): Date {
  const [y, m, d] = workDate.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d) + (parseHHMM(cutoff) - IST_OFFSET_MINUTES) * 60_000);
}

/** The instant of a clock time within a work day: ("2026-10-26", "18:00") → 26 Oct 18:00 IST; "01:30" → 27 Oct 01:30 IST. */
export function instantInWorkDay(workDate: string, hhmm: string, cutoff: string): Date {
  return new Date(workDayStart(workDate, cutoff).getTime() + clockToWorkDayMinutes(hhmm, cutoff) * 60_000);
}

/** Like instantInWorkDay, but for a check-out: the cut-off time (02:00) means the end of the work day. */
export function checkOutInstantInWorkDay(workDate: string, hhmm: string, cutoff: string): Date {
  const at = instantInWorkDay(workDate, hhmm, cutoff);
  return clockToWorkDayMinutes(hhmm, cutoff) === 0 ? new Date(at.getTime() + 24 * 60 * 60_000) : at;
}

/** Day of week of a work date: 0 = Sunday … 6 = Saturday. */
export function dayOfWeek(workDate: string): number {
  const [y, m, d] = workDate.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
