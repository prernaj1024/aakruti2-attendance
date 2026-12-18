"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { TodayResponse } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Card,
  Check,
  Moon,
  ProgressBar,
  QrCode,
  StatCard,
  StatusPill,
  Switch,
  Textarea,
} from "@aakruti/ui";
import { ClockToggle } from "@/components/time-field";
import { api } from "@/lib/api-client";
import { useClock } from "@/lib/clock";
import { errorMessage } from "@/lib/errors";
import { formatClock, formatDuration, formatTime } from "./format";

type Props = { t: Messages; locale: Locale; data: TodayResponse };

const flagLabel = (t: Messages, flag: string) =>
  ({
    late: t.attendance.flagLate,
    early_leave: t.attendance.flagEarly,
    half_day: t.attendance.flagHalf,
    sunday: t.attendance.flagSunday,
    auto_checkout: t.attendance.flagAuto,
    weak_gps: t.attendance.flagWeak,
  })[flag];

/** Staff home: status + live timer + the big scan button, night-shift toggle, month summary. */
export function StaffToday({ t, locale, data }: Props) {
  const router = useRouter();
  const [clock] = useClock();
  const { session } = data;
  const [hasNote, setHasNote] = useState(Boolean(data.workNote));
  const isIn = Boolean(session && !session.checkOutAt);
  const isDone = Boolean(session?.checkOutAt);

  // Live "worked today" while checked in.
  const [extra, setExtra] = useState(0);
  useEffect(() => {
    if (!isIn) return;
    const loadedAt = Date.now();
    const id = setInterval(() => setExtra(Math.floor((Date.now() - loadedAt) / 60_000)), 15_000);
    return () => clearInterval(id);
  }, [isIn, data.now]);
  const worked = (session?.workedMinutes ?? 0) + (isIn ? extra : 0);

  const [night, setNight] = useState(session?.nightShift ?? false);
  const [nightBusy, setNightBusy] = useState(false);
  const [nightError, setNightError] = useState<string | null>(null);
  useEffect(() => setNight(session?.nightShift ?? false), [session?.nightShift]);

  async function toggleNight(on: boolean) {
    setNight(on);
    setNightBusy(true);
    setNightError(null);
    try {
      await api("/attendance/night-shift", { body: { on } });
      router.refresh();
    } catch (err) {
      setNight(!on);
      setNightError(errorMessage(t, err));
    } finally {
      setNightBusy(false);
    }
  }

  const lunch = data.shift.breaks[0];
  const tea = data.shift.breaks[1];
  const flags = session?.flags.filter((f) => f !== "sunday" || isIn) ?? [];
  const tone = !session ? "neutral" : flags.includes("late") ? "warning" : isDone ? "info" : "success";

  return (
    <div className="flex flex-col gap-4">
      {data.isWeeklyOff && !session && <Alert tone="info">{t.attendance.weeklyOff}</Alert>}

      <Card className="flex flex-col gap-5 rounded-2xl p-5 shadow-md">
        <div className="flex items-center justify-between gap-3">
          <StatusPill tone={tone}>
            {!session
              ? t.attendance.notCheckedIn
              : isDone
                ? t.attendance.doneForToday
                : flags.includes("late")
                  ? t.attendance.flagLate
                  : t.attendance.onTime}
          </StatusPill>
          {session && (
            <span className="text-sm text-text-muted">
              {isDone
                ? format(t.attendance.checkedOutAt, { time: formatTime(session.checkOutAt!, locale, clock) })
                : format(t.attendance.checkedInAt, { time: formatTime(session.checkInAt, locale, clock) })}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <span className="font-en text-[2.75rem] leading-tight font-extrabold tracking-tight tabular-nums">
            {formatDuration(worked, locale)}
          </span>
          <span className="text-sm text-text-muted">{t.attendance.workedToday}</span>
        </div>

        <div className="flex flex-col gap-1.5">
          <ProgressBar value={(worked / data.shift.fullShiftMinutes) * 100} label={t.attendance.workedToday} />
          <div className="flex justify-between text-xs text-text-muted">
            <span>{format(t.attendance.dayTarget, { hours: formatDuration(data.shift.fullShiftMinutes, locale) })}</span>
            <span>{format(t.attendance.shiftEnds, { time: formatClock(data.shift.end, locale) })}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lunch && (
            <span className="rounded-full bg-surface-muted px-3 py-1.5 text-xs text-text-subtle">
              {format(t.attendance.lunch, { start: formatClock(lunch.start, locale), end: formatClock(lunch.end, locale) })}
            </span>
          )}
          {tea && (
            <span className="rounded-full bg-surface-muted px-3 py-1.5 text-xs text-text-subtle">
              {format(t.attendance.tea, { start: formatClock(tea.start, locale), end: formatClock(tea.end, locale) })}
            </span>
          )}
          {flags
            .filter((f) => f !== "late")
            .map((f) =>
              flagLabel(t, f) ? (
                <StatusPill key={f} tone={f === "sunday" ? "info" : "warning"} size="sm" dot={false}>
                  {flagLabel(t, f)}
                </StatusPill>
              ) : null,
            )}
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-xs text-text-muted">{t.clock.label}</span>
          <ClockToggle t={t} />
        </div>

        {isIn && !hasNote && (
          <Alert tone="warning">{t.attendance.workNeededToCheckOut}</Alert>
        )}

        {isDone ? (
          <div className="flex h-14 items-center justify-center gap-2 rounded-lg bg-status-success-bg font-semibold text-status-success">
            <Check className="size-5" aria-hidden />
            {t.attendance.doneForToday}
          </div>
        ) : (
          isIn && !hasNote ? (
            <Button size="lg" fullWidth className="h-14 text-md" disabled leadingIcon={<QrCode className="size-5" aria-hidden />}>
              {t.attendance.scanToCheckOut}
            </Button>
          ) : (
            <Button asChild size="lg" fullWidth className="h-14 text-md">
              <Link href={`/${locale}/check`}>
                <QrCode className="size-5" aria-hidden />
                {isIn ? t.attendance.scanToCheckOut : t.attendance.scanToCheckIn}
              </Link>
            </Button>
          )
        )}
      </Card>

      {isIn && (
        <Card className="flex flex-col gap-3 rounded-2xl p-4">
          <div className="flex items-center gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-status-night-bg text-status-night">
              <Moon className="size-5" aria-hidden />
            </span>
            <div className="flex flex-1 flex-col">
              <label htmlFor="night-toggle" className="text-base font-semibold">
                {t.attendance.tonightTitle}
              </label>
              <span className="text-xs text-text-muted">
                {data.nightShiftMarkedByAdmin ? t.attendance.tonightMarked : t.attendance.tonightSub}
              </span>
            </div>
            <Switch
              id="night-toggle"
              tone="night"
              checked={night || data.nightShiftMarkedByAdmin}
              disabled={nightBusy || data.nightShiftMarkedByAdmin || !data.canToggleNightShift}
              onCheckedChange={toggleNight}
            />
          </div>
          {nightError && <Alert tone="danger">{nightError}</Alert>}
        </Card>
      )}

      <WorkNoteCard t={t} initial={data.workNote} onSaved={() => setHasNote(true)} />

      <section className="flex flex-col gap-2.5">
        <h2 className="text-base font-bold">{t.attendance.monthTitle}</h2>
        <div className="grid grid-cols-4 gap-2">
          <StatCard value={data.month.present} label={t.attendance.present} />
          <StatCard value={`${data.month.late % 3}/3`} label={t.attendance.late} tone={data.month.late % 3 === 2 ? "warning" : undefined} />
          <StatCard
            value={`${data.month.earlyLeave % 3}/3`}
            label={t.attendance.early}
            tone={data.month.earlyLeave % 3 === 2 ? "warning" : undefined}
          />
          <StatCard value={data.month.halfDay} label={t.attendance.halfDay} />
        </div>
        {data.month.late % 3 === 2 && <Alert tone="warning">{t.attendance.lateWarning}</Alert>}
        {data.month.earlyLeave % 3 === 2 && <Alert tone="warning">{t.attendance.earlyWarning}</Alert>}
      </section>
    </div>
  );
}

/** "Today's work": the staff member writes what they're working on; the admin sees it. */
function WorkNoteCard({ t, initial, onSaved }: { t: Messages; initial: string | null; onSaved: () => void }) {
  const [text, setText] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ text: string | null }>("/attendance/work-note", { body: { text } });
      setSaved(res.text ?? "");
      setText(res.text ?? "");
      setNotice(true);
      onSaved();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex flex-col">
        <label htmlFor="work-note" className="text-base font-semibold">
          {t.attendance.workTitle} <span className="text-status-danger" aria-hidden>*</span>
          <span className="sr-only"> ({t.common.required})</span>
        </label>
        <span className="text-xs text-text-muted">{t.attendance.workHint}</span>
      </div>
      <Textarea
        id="work-note"
        rows={3}
        required
        aria-required
        maxLength={500}
        value={text}
        placeholder={t.attendance.workPlaceholder}
        onChange={(e) => {
          setText(e.target.value);
          setNotice(false);
        }}
      />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-status-success" aria-live="polite">
          {notice ? t.attendance.workSaved : ""}
        </span>
        <Button size="sm" loading={busy} disabled={text.trim() === saved.trim() || text.trim().length < 3} onClick={save}>
          {t.attendance.workSave}
        </Button>
      </div>
    </Card>
  );
}
