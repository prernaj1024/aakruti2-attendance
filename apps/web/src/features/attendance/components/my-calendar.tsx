"use client";

import { useState, type FormEvent } from "react";
import { CORRECTION_WINDOW_DAYS, type CorrectionView, type DayCell, type MonthCalendar } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  cn,
  Dialog,
  FormField,
  Moon,
  Skeleton,
  StatCard,
  StatusPill,
  Textarea,
} from "@aakruti/ui";
import { MonthSwitcher, shiftMonth } from "@/components/month-switcher";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { ClockToggle, TimeField } from "@/components/time-field";
import { useClock } from "@/lib/clock";
import { useApiData } from "@/lib/use-api";
import { dayCellClass, dayTone, flagText, LEGEND } from "./day-status";
import { addDaysTo, clockOf, formatDate, formatDuration, formatTime } from "./format";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; today: string; currentMonth: string };
type Filter = "present" | "absent" | "leave" | "late" | "early" | "half" | "sunday" | "night";

/** Which days a count card stands for (tapping the card highlights them). */
const matches: Record<Filter, (d: DayCell) => boolean> = {
  present: (d) => ["present", "late", "half_day"].includes(d.status),
  absent: (d) => d.status === "absent",
  leave: (d) => d.status === "leave" || d.status === "leave_unpaid",
  late: (d) => d.status !== "sunday_work" && d.flags.includes("late"),
  early: (d) => d.status !== "sunday_work" && d.flags.includes("early_leave"),
  half: (d) => d.status !== "sunday_work" && d.flags.includes("half_day"),
  sunday: (d) => d.status === "sunday_work",
  night: (d) => d.nightShift,
};

/** Staff "My attendance": month calendar, day details, correction requests. */
export function MyCalendar({ t, locale, today, currentMonth }: Props) {
  const [month, setMonth] = useState(currentMonth);
  const cal = useApiData<MonthCalendar>(t, `/attendance/month?month=${month}`);
  const requests = useApiData<{ rows: CorrectionView[] }>(t, "/corrections/mine");
  const [selected, setSelected] = useState<DayCell | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter | null>(null);
  const pick = (f: Filter) => setFilter((cur) => (cur === f ? null : f));

  const days = cal.data?.month === month ? cal.data.days : null;
  const lead = days ? new Date(`${days[0]!.date}T00:00:00Z`).getUTCDay() : 0;
  const weekdays = t.calendar.weekdays.split(",");
  const s = cal.data?.summary;

  return (
    <div className="flex flex-col gap-5">
      <MonthSwitcher
        value={month}
        onChange={(m) => {
          setMonth(m);
          setFilter(null);
        }}
        locale={locale}
        max={shiftMonth(currentMonth, 12)}
        labels={{ previous: t.common.prevMonth, next: t.common.nextMonth }}
        className="justify-center"
      />
      {cal.error && <Alert tone="danger">{cal.error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <div className="grid grid-cols-4 gap-2">
        <StatCard value={s?.present ?? "–"} label={t.calendar.present} onClick={() => pick("present")} selected={filter === "present"} />
        <StatCard
          value={s?.absent ?? "–"}
          label={t.calendar.absent}
          tone={s && s.absent > 0 ? "danger" : undefined}
          onClick={() => pick("absent")}
          selected={filter === "absent"}
        />
        <StatCard value={s?.leave ?? "–"} label={t.calendar.leave} onClick={() => pick("leave")} selected={filter === "leave"} />
        <StatCard
          value={s?.late ?? "–"}
          label={t.calendar.late}
          tone={s && s.late >= 2 ? "warning" : undefined}
          onClick={() => pick("late")}
          selected={filter === "late"}
        />
      </div>

      <Card className="rounded-2xl p-3 sm:p-4">
        <div className="grid grid-cols-7 gap-1.5 pb-1.5 text-center text-xs font-semibold text-text-muted">
          {weekdays.map((w) => (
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
                onClick={() => setSelected(d)}
                disabled={d.status === "not_employed"}
                aria-label={`${formatDate(d.date, locale, { day: "numeric", month: "long" })}: ${t.dayStatus[d.status]}`}
                className={cn(
                  "relative flex aspect-square cursor-pointer flex-col items-center justify-center rounded-lg text-sm font-bold tabular-nums transition hover:scale-105 disabled:cursor-default disabled:hover:scale-100",
                  dayCellClass[d.status],
                  d.status === "future" && "border border-border",
                  filter && !matches[filter](d) && "opacity-20",
                  filter && matches[filter](d) && "ring-2 ring-text ring-offset-1",
                )}
              >
                {Number(d.date.slice(8))}
                {d.nightShift && <Moon className="absolute top-1 right-1 size-3" aria-hidden />}
              </button>
            ))}
          </div>
        ) : (
          <Skeleton className="aspect-[7/5] w-full rounded-lg" />
        )}
        <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-border pt-3 text-xs text-text-muted">
          {LEGEND.map((status) => (
            <li key={status} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-3 rounded-sm", dayCellClass[status])} />
              {t.dayStatus[status]}
            </li>
          ))}
        </ul>
      </Card>

      {filter && days && (
        <Card className="flex flex-col gap-2 rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold">
              {format(t.calendar.filterTitle, { label: filterLabel(t, filter), n: days.filter(matches[filter]).length })}
            </span>
            <Button size="sm" variant="ghost" onClick={() => setFilter(null)}>
              {t.calendar.showAll}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {days.filter(matches[filter]).map((d) => (
              <button
                key={d.date}
                type="button"
                onClick={() => setSelected(d)}
                className={cn("cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold", dayCellClass[d.status])}
              >
                {formatDate(d.date, locale, { weekday: "short", day: "numeric" })}
              </button>
            ))}
          </div>
        </Card>
      )}

      {s && (
        <div className="grid grid-cols-4 gap-2">
          <StatCard
            value={s.earlyLeave}
            label={t.calendar.early}
            tone={s.earlyLeave >= 2 ? "warning" : undefined}
            onClick={() => pick("early")}
            selected={filter === "early"}
          />
          <StatCard value={s.halfDay} label={t.calendar.halfDay} onClick={() => pick("half")} selected={filter === "half"} />
          <StatCard value={s.sundayWork} label={t.calendar.sundayWork} onClick={() => pick("sunday")} selected={filter === "sunday"} />
          <StatCard value={s.nightShifts} label={t.calendar.nights} onClick={() => pick("night")} selected={filter === "night"} />
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-md font-bold">{t.calendar.myRequests}</h2>
        {requests.data && requests.data.rows.length === 0 && <p className="text-sm text-text-muted">{t.calendar.noRequests}</p>}
        {requests.data?.rows.map((r) => (
          <CorrectionCard key={r.id} t={t} locale={locale} r={r} onChange={() => void requests.reload()} />
        ))}
      </section>

      <DayDialog
        t={t}
        locale={locale}
        today={today}
        day={selected}
        onClose={() => setSelected(null)}
        onSent={() => {
          setSelected(null);
          setNotice(t.calendar.sent);
          void requests.reload();
        }}
      />
    </div>
  );
}

function filterLabel(t: Messages, f: Filter): string {
  return {
    present: t.calendar.present,
    absent: t.calendar.absent,
    leave: t.calendar.leave,
    late: t.calendar.late,
    early: t.calendar.early,
    half: t.calendar.halfDay,
    sunday: t.calendar.sundayWork,
    night: t.calendar.nights,
  }[f];
}

const statusTone = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", CANCELLED: "neutral" } as const;

export function requestStatusLabel(t: Messages, status: keyof typeof statusTone) {
  return { PENDING: t.common.pending, APPROVED: t.common.approved, REJECTED: t.common.rejected, CANCELLED: t.common.cancelled }[status];
}

function CorrectionCard({ t, locale, r, onChange }: { t: Messages; locale: Locale; r: CorrectionView; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Card className="flex flex-col gap-2 rounded-xl p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{formatDate(r.workDate, locale, { weekday: "short", day: "numeric", month: "short" })}</span>
        <StatusPill tone={statusTone[r.status]} size="sm">
          {requestStatusLabel(t, r.status)}
        </StatusPill>
      </div>
      <p className="text-sm tabular-nums">
        {format(t.calendar.requested, {
          in: r.requestedCheckIn ? formatTime(r.requestedCheckIn, locale) : "—",
          out: r.requestedCheckOut ? formatTime(r.requestedCheckOut, locale) : "—",
        })}
      </p>
      {r.requestedFullDay && (
        <StatusPill tone="info" size="sm" dot={false} className="self-start">
          {t.calendar.askFullDay}
        </StatusPill>
      )}
      <p className="text-sm text-text-muted">{r.reason}</p>
      {r.decisionNote && <p className="text-sm italic text-text-muted">“{r.decisionNote}”</p>}
      {r.status === "PENDING" && (
        <Button
          size="sm"
          variant="secondary"
          className="self-start"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await api(`/corrections/${r.id}/cancel`, { method: "POST" });
              onChange();
            } finally {
              setBusy(false);
            }
          }}
        >
          {t.common.withdraw}
        </Button>
      )}
    </Card>
  );
}

function DayDialog({
  t,
  locale,
  today,
  day,
  onClose,
  onSent,
}: {
  t: Messages;
  locale: Locale;
  today: string;
  day: DayCell | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [clock] = useClock();
  const askable = day && day.status !== "future" && day.status !== "not_employed" && day.status !== "holiday";
  // Only today and the last few days can be corrected.
  const tooOld = Boolean(askable && day.date < addDaysTo(today, -CORRECTION_WINDOW_DAYS));
  const canAsk = askable && !tooOld;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!day) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api("/corrections", {
        body: {
          workDate: day.date,
          checkIn: String(f.get("checkIn") ?? ""),
          checkOut: String(f.get("checkOut") ?? ""),
          reason: String(f.get("reason") ?? ""),
          fullDay: f.get("fullDay") === "on",
        },
      });
      setAsking(false);
      onSent();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  // The status pill already says "Half day" / "Late" — don't repeat it as a flag.
  const flags =
    day?.flags
      .filter((f) => !(f === "half_day" && day.status === "half_day") && !(f === "late" && day.status === "late") && f !== "sunday")
      .map((f) => flagText(t, f))
      .filter(Boolean) ?? [];

  return (
    <Dialog
      open={day !== null}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setAsking(false);
          setError(null);
        }
      }}
      variant="sheet"
      closeLabel={t.common.close}
      title={day ? formatDate(day.date, locale, { weekday: "long", day: "numeric", month: "long" }) : ""}
    >
      {day && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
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
          {day.waived.includes("half_day") && <Alert tone="success">{t.calendar.countedFull}</Alert>}
          {day.remark && (day.flags.includes("manual") || day.flags.includes("corrected")) && (
            <p className="rounded-md bg-surface-muted px-3 py-2 text-sm">
              <span className="font-semibold">{t.calendar.adminRemark}: </span>
              {day.remark.replace(/^Correction: /, "")}
            </p>
          )}
          {day.holidayName && <p className="text-sm">{format(t.calendar.holiday, { name: day.holidayName })}</p>}
          {day.leaveCode && <p className="text-sm">{format(t.calendar.leaveCode, { code: day.leaveCode })}</p>}
          {day.checkInAt ? (
            <dl className="grid grid-cols-3 gap-2 rounded-lg bg-surface-muted p-3 text-center">
              <div>
                <dt className="text-xs text-text-muted">{t.calendar.in}</dt>
                <dd className="font-bold tabular-nums">{formatTime(day.checkInAt, locale, clock)}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{t.calendar.out}</dt>
                <dd className="font-bold tabular-nums">{day.checkOutAt ? formatTime(day.checkOutAt, locale, clock) : "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-text-muted">{t.calendar.worked}</dt>
                <dd className="font-bold tabular-nums">{formatDuration(day.workedMinutes, locale)}</dd>
              </div>
            </dl>
          ) : null}
          {day.workNote && (
            <p className="rounded-md bg-surface-muted px-3 py-2 text-sm">
              <span className="font-semibold">{t.calendar.workNote}: </span>
              {day.workNote}
            </p>
          )}
          {tooOld && <p className="text-sm text-text-muted">{format(t.calendar.correctionTooOld, { days: CORRECTION_WINDOW_DAYS })}</p>}

          {canAsk && !asking && (
            <Button variant="secondary" onClick={() => setAsking(true)}>
              {t.calendar.requestCorrection}
            </Button>
          )}
          {asking && (
            <form ref={watchForm} onSubmit={submit} method="post" className="flex flex-col gap-4 border-t border-border pt-4" noValidate>
              <p className="text-sm text-text-muted">{t.calendar.correctionHint}</p>
              {error && <Alert tone="danger">{error}</Alert>}
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-text-muted">{t.calendar.timeHint}</span>
                <ClockToggle t={t} />
              </div>
              <TimeField t={t} name="checkIn" label={t.calendar.checkInTime} defaultValue={clockOf(day.checkInAt)} />
              <TimeField
                t={t}
                name="checkOut"
                label={t.calendar.checkOutTime}
                defaultValue={day.flags.includes("auto_checkout") ? "" : clockOf(day.checkOutAt)}
                defaultPeriod="pm"
              />
              {(day.status === "half_day" || day.flags.includes("half_day")) && (
                <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-surface-muted p-3 text-sm">
                  <Checkbox name="fullDay" />
                  <span className="flex flex-col">
                    <span className="font-semibold">{t.calendar.askFullDay}</span>
                    <span className="text-xs text-text-muted">{t.calendar.askFullDayHint}</span>
                  </span>
                </label>
              )}
              <FormField label={t.common.reason}>
                <Textarea name="reason" rows={2} placeholder={t.calendar.reasonPlaceholder} required />
              </FormField>
              <Button type="submit" loading={busy} disabled={!formDirty}>
                {t.calendar.send}
              </Button>
            </form>
          )}
        </div>
      )}
    </Dialog>
  );
}
