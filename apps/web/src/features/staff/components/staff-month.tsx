"use client";

import { useState } from "react";
import type { DayCell, MonthCalendar } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { Alert, Card, Check, cn, Moon, Skeleton, StatCard, StatusPill } from "@aakruti/ui";
import { MonthSwitcher } from "@/components/month-switcher";
import { dayCellClass, dayTone, flagText, LEGEND } from "@/features/attendance/components/day-status";
import { formatDate, formatDuration, formatTime, formatTimeShort } from "@/features/attendance/components/format";
import { useApiData } from "@/lib/use-api";

type Props = { t: Messages; locale: Locale; staffId: string; currentMonth: string };

/** Staff profile: this one person's month — calendar with times, totals, and a day's details on tap. */
export function StaffMonth({ t, locale, staffId, currentMonth }: Props) {
  const [month, setMonth] = useState(currentMonth);
  const [picked, setPicked] = useState<DayCell | null>(null);
  const { data, error } = useApiData<MonthCalendar>(t, `/staff/${staffId}/month?month=${month}`);
  const days = data?.month === month ? data.days : null;
  const lead = days ? new Date(`${days[0]!.date}T00:00:00Z`).getUTCDay() : 0;
  const s = data?.summary;

  return (
    <Card className="flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
      <MonthSwitcher
        value={month}
        onChange={(m) => {
          setMonth(m);
          setPicked(null);
        }}
        locale={locale}
        max={currentMonth}
        labels={{ previous: t.common.prevMonth, next: t.common.nextMonth }}
        className="justify-center"
      />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <StatCard value={s?.present ?? "–"} label={t.calendar.present} />
        <StatCard value={s?.absent ?? "–"} label={t.calendar.absent} tone={s && s.absent > 0 ? "danger" : undefined} />
        <StatCard value={s?.leave ?? "–"} label={t.calendar.leave} />
        <StatCard value={s?.late ?? "–"} label={t.calendar.late} tone={s && s.late >= 3 ? "warning" : undefined} />
        <StatCard value={s?.halfDay ?? "–"} label={t.attendance.halfDay} />
      </div>

      <div>
        <div className="grid grid-cols-7 gap-1.5 pb-1.5 text-center text-xs font-semibold text-text-muted">
          {t.calendar.weekdays.split(",").map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        {days ? (
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: lead }, (_, i) => (
              <span key={`lead-${i}`} />
            ))}
            {days.map((d) => (
              <button
                key={d.date}
                type="button"
                disabled={d.status === "not_employed" || d.status === "future"}
                onClick={() => setPicked(d)}
                aria-label={`${formatDate(d.date, locale, { day: "numeric", month: "long" })}: ${t.dayStatus[d.status]}`}
                aria-pressed={picked?.date === d.date}
                className={cn(
                  "relative flex h-16 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 leading-tight hover:ring-2 hover:ring-primary disabled:cursor-default disabled:hover:ring-0",
                  dayCellClass[d.status],
                  d.status === "future" && "border border-dashed border-border",
                  picked?.date === d.date && "ring-2 ring-text ring-offset-1",
                )}
              >
                <span className="text-sm font-bold tabular-nums">{Number(d.date.slice(8))}</span>
                {d.checkInAt ? (
                  <span className="hidden text-[10px] whitespace-nowrap tabular-nums opacity-85 sm:block">
                    {formatTimeShort(d.checkInAt, locale)}–{d.checkOutAt ? formatTimeShort(d.checkOutAt, locale) : "…"}
                  </span>
                ) : (
                  d.status !== "future" && d.status !== "not_employed" && <span className="text-[10px] font-semibold opacity-85">{t.dayCode[d.status]}</span>
                )}
                {d.nightShift && <Moon className="absolute top-1 right-1 size-2.5" aria-hidden />}
                {d.waived.length > 0 && <Check className="absolute top-1 left-1 size-2.5" strokeWidth={3} aria-hidden />}
              </button>
            ))}
          </div>
        ) : (
          <Skeleton className="aspect-[7/4] w-full rounded-lg" />
        )}
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-border pt-3 text-xs text-text-muted">
          {LEGEND.map((status) => (
            <li key={status} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-3 rounded-sm", dayCellClass[status])} />
              {t.dayStatus[status]}
            </li>
          ))}
        </ul>
      </div>

      {picked && <DayDetails t={t} locale={locale} day={picked} />}
    </Card>
  );
}

function DayDetails({ t, locale, day }: { t: Messages; locale: Locale; day: DayCell }) {
  // The status pill already says "Half day" / "Late" — don't repeat it as a flag.
  const flags = day.flags
    .filter((f) => !(f === "half_day" && day.status === "half_day") && !(f === "late" && day.status === "late") && f !== "sunday")
    .map((f) => flagText(t, f))
    .filter(Boolean);
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border p-4" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-bold">{formatDate(day.date, locale, { weekday: "long", day: "numeric", month: "long" })}</span>
        <StatusPill tone={dayTone[day.status]}>{t.dayStatus[day.status]}</StatusPill>
        {day.nightShift && (
          <StatusPill tone="night" dot={false}>
            {t.attendance.flagNight}
          </StatusPill>
        )}
        {flags.map((f) => (
          <StatusPill key={f} tone="neutral" size="sm" dot={false}>
            {f}
          </StatusPill>
        ))}
      </div>
      {day.checkInAt && (
        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-surface-muted p-3 text-center">
          <div>
            <dt className="text-xs text-text-muted">{t.calendar.in}</dt>
            <dd className="font-bold tabular-nums">{formatTime(day.checkInAt, locale)}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">{t.calendar.out}</dt>
            <dd className="font-bold tabular-nums">{day.checkOutAt ? formatTime(day.checkOutAt, locale) : "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-text-muted">{t.calendar.worked}</dt>
            <dd className="font-bold tabular-nums">{formatDuration(day.workedMinutes, locale)}</dd>
          </div>
        </dl>
      )}
      {day.holidayName && <p className="text-sm">{format(t.calendar.holiday, { name: day.holidayName })}</p>}
      {day.leaveCode && <p className="text-sm">{format(t.calendar.leaveCode, { code: day.leaveCode })}</p>}
      {day.remark && (
        <p className="text-sm">
          <span className="font-semibold">{t.adminAttendance.remark}: </span>
          {day.remark}
        </p>
      )}
      {day.workNote && (
        <p className="text-sm">
          <span className="font-semibold">{t.calendar.workNote}: </span>
          {day.workNote}
        </p>
      )}
    </div>
  );
}
