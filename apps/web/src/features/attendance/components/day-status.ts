import type { DayStatus } from "@aakruti/core/attendance";
import type { Messages } from "@aakruti/i18n";
import type { StatusTone } from "@aakruti/ui";

/** Cell colours for the staff calendar and the admin grid — one distinct hue per kind of day (tokens `day-*`). */
export const dayCellClass: Record<DayStatus, string> = {
  present: "bg-day-present text-day-present-fg",
  late: "bg-day-late text-day-late-fg",
  half_day: "bg-day-half-day text-day-half-day-fg",
  absent: "bg-day-absent text-day-absent-fg",
  leave: "bg-day-leave text-day-leave-fg",
  leave_unpaid: "bg-day-leave-unpaid text-day-leave-unpaid-fg",
  off: "bg-day-off text-day-off-fg",
  holiday: "bg-day-holiday text-day-holiday-fg",
  sunday_work: "bg-day-sunday-work text-day-sunday-work-fg",
  future: "bg-surface text-text-muted",
  not_employed: "bg-surface text-text-muted opacity-40",
};

export const dayTone: Record<DayStatus, StatusTone> = {
  present: "success",
  late: "warning",
  half_day: "warning",
  absent: "danger",
  leave: "info",
  leave_unpaid: "danger",
  off: "neutral",
  holiday: "neutral",
  sunday_work: "night",
  future: "neutral",
  not_employed: "neutral",
};

/** Statuses shown in the colour key. */
export const LEGEND: DayStatus[] = ["present", "late", "half_day", "absent", "leave", "leave_unpaid", "holiday", "off", "sunday_work"];

/** Translated label for an attendance flag, or undefined for internal ones. */
export function flagText(t: Messages, flag: string): string | undefined {
  return (
    {
      late: t.attendance.flagLate,
      early_leave: t.attendance.flagEarly,
      half_day: t.attendance.flagHalf,
      sunday: t.attendance.flagSunday,
      auto_checkout: t.attendance.flagAuto,
      weak_gps: t.attendance.flagWeak,
      manual: t.adminAttendance.manualEntry,
      corrected: t.nav.corrections,
      test_mode: t.testQr.flag,
      adjusted: t.adminAttendance.adjusted,
      imported: t.import.flag,
    } as Record<string, string>
  )[flag];
}
