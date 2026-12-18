"use client";

import { useState, type FormEvent } from "react";
import type { LeaveRequestView, MyLeaveResponse } from "@aakruti/core/leave";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  FormField,
  Gift,
  Plus,
  RadioGroup,
  RadioItem,
  Select,
  Skeleton,
  StatusPill,
  Textarea,
} from "@aakruti/ui";
import { DateRangePicker } from "@/components/date-range-picker";
import { addDaysTo, formatDate, formatDateRange, formatDays } from "@/features/attendance/components/format";
import { requestStatusLabel } from "@/features/attendance/components/my-calendar";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; today: string };

export const leaveTypeName = (type: { name: string; nameHi: string | null }, locale: Locale) =>
  locale === "hi" && type.nameHi ? type.nameHi : type.name;

const statusTone = { PENDING: "warning", APPROVED: "success", REJECTED: "danger", CANCELLED: "neutral" } as const;

export function daysText(t: Messages, n: number) {
  return n === 0.5 ? t.common.halfDayCount : n === 1 ? t.common.day : format(t.common.days, { n: formatDays(n) });
}

/** Staff leave: balances, apply, my requests, upcoming holidays. */
export function MyLeave({ t, locale, today }: Props) {
  const { data, error, reload } = useApiData<MyLeaveResponse>(t, "/leave/mine");
  const [applyOpen, setApplyOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<LeaveRequestView | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex flex-col gap-5">
      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      <section className="flex flex-col gap-3">
        <h2 className="text-md font-bold">{t.leave.balances}</h2>
        <div className="grid grid-cols-2 gap-2.5">
          {data
            ? data.balances.map((b) => (
                <Card key={b.type.id} className="flex flex-col gap-1 rounded-xl p-4">
                  <span className="text-sm font-semibold text-text-muted">{leaveTypeName(b.type, locale)}</span>
                  {b.available === null ? (
                    <span className="text-xs text-text-muted">{t.leave.noLimit}</span>
                  ) : (
                    <span className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-extrabold tabular-nums">{formatDays(b.available)}</span>
                      <span className="text-sm text-text-muted">{t.leave.available}</span>
                    </span>
                  )}
                  {b.pending > 0 && <span className="text-xs text-status-warning">{format(t.leave.pendingDays, { n: formatDays(b.pending) })}</span>}
                  {b.expiries && b.expiries.length > 0 && (
                    <span className="text-xs text-text-muted">
                      {format(t.leave.expires, { n: b.expiries.filter((d) => d === b.expiries![0]).length, date: formatDate(b.expiries[0]!, locale) })}
                    </span>
                  )}
                </Card>
              ))
            : Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
        <Button size="lg" leadingIcon={<Plus className="size-5" aria-hidden />} onClick={() => setApplyOpen(true)} disabled={!data}>
          {t.leave.apply}
        </Button>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-md font-bold">{t.leave.myRequests}</h2>
        {data && data.requests.length === 0 && <p className="text-sm text-text-muted">{t.leave.noRequests}</p>}
        {data?.requests.map((r) => (
          <Card key={r.id} className="flex flex-col gap-2 rounded-xl p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{leaveTypeName(r.type, locale)}</span>
              <StatusPill tone={statusTone[r.status]} size="sm">
                {requestStatusLabel(t, r.status)}
              </StatusPill>
            </div>
            <p className="text-sm tabular-nums">
              {formatDateRange(r.startDate, r.endDate, locale)} · {daysText(t, r.days)}
              {r.halfDay && ` · ${r.halfDay === "FIRST" ? t.leave.firstHalfShort : t.leave.secondHalfShort}`}
            </p>
            {r.status === "APPROVED" && r.unpaidDays > 0 && (
              <p className="text-sm text-status-danger">{format(t.leave.unpaidPart, { n: formatDays(r.unpaidDays) })}</p>
            )}
            {r.reason && <p className="text-sm text-text-muted">{r.reason}</p>}
            {r.decisionNote && <p className="text-sm italic text-text-muted">“{r.decisionNote}”</p>}
            {r.status === "PENDING" && (
              <Button size="sm" variant="secondary" className="self-start" onClick={() => setCancelling(r)}>
                {t.leave.cancel}
              </Button>
            )}
          </Card>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-md font-bold">{t.leave.holidaysTitle}</h2>
        {data && data.holidays.length === 0 && <p className="text-sm text-text-muted">{t.leave.noHolidays}</p>}
        {data && data.holidays.length > 0 && (
          <Card className="divide-y divide-border rounded-xl">
            {data.holidays.map((h) => (
              <div key={h.date} className="flex items-center gap-3 px-4 py-3">
                <Gift className="size-4 shrink-0 text-text-muted" aria-hidden />
                <span className="flex-1 font-semibold">{h.name}</span>
                <span className="text-sm text-text-muted tabular-nums">{formatDate(h.date, locale, { weekday: "short", day: "numeric", month: "short" })}</span>
              </div>
            ))}
          </Card>
        )}
      </section>

      {data && (
        <ApplyDialog
          t={t}
          locale={locale}
          today={today}
          open={applyOpen}
          onOpenChange={setApplyOpen}
          types={data.balances.map((b) => b.type)}
          holidays={new Set(data.holidays.map((h) => h.date))}
          onDone={(unpaid) => {
            setApplyOpen(false);
            setNotice(unpaid > 0 ? format(t.leave.submittedUnpaid, { n: formatDays(unpaid) }) : t.leave.submitted);
            void reload();
          }}
        />
      )}

      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={t.leave.cancelTitle}
        description={cancelling ? `${leaveTypeName(cancelling.type, locale)} · ${formatDateRange(cancelling.startDate, cancelling.endDate, locale)}` : undefined}
        confirmLabel={t.leave.cancel}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        tone="danger"
        loading={busy}
        onConfirm={async () => {
          if (!cancelling) return;
          setBusy(true);
          try {
            await api(`/leave/${cancelling.id}/cancel`, { method: "POST" });
            setCancelling(null);
            void reload();
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

function ApplyDialog({
  t,
  locale,
  today,
  open,
  onOpenChange,
  types,
  holidays,
  onDone,
}: {
  t: Messages;
  locale: Locale;
  today: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  types: MyLeaveResponse["balances"][number]["type"][];
  holidays: ReadonlySet<string>;
  onDone: (unpaidDays: number) => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [length, setLength] = useState("FULL");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const oneDay = from === to;
  // Sundays and holidays inside the range are not counted as leave.
  const isOff = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0 || holidays.has(d);
  let workingDays = 0;
  for (let d = from; d <= to; d = addDaysTo(d, 1)) if (!isOff(d)) workingDays++;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ estimate: { unpaidDays: number } }>("/leave", {
        body: {
          leaveTypeId: String(f.get("leaveTypeId")),
          startDate: from,
          endDate: to,
          halfDay: oneDay && length !== "FULL" ? length : null,
          reason: String(f.get("reason") ?? ""),
        },
      });
      setFormKey((k) => k + 1);
      setFrom(today);
      setTo(today);
      setLength("FULL");
      onDone(res.estimate.unpaidDays);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t.leave.applyTitle} closeLabel={t.common.close} variant="sheet">
      <form ref={watchForm} key={formKey} onSubmit={submit} method="post" className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        {/* Dates and length live in state; mirrored here so a change enables the button. */}
        <input type="hidden" name="range" value={`${from}|${to}|${length}`} />
        <FormField label={t.leave.type}>
          <Select name="leaveTypeId" options={types.map((ty) => ({ value: ty.id, label: leaveTypeName(ty, locale) }))} />
        </FormField>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">{t.leave.dates}</span>
          <DateRangePicker
            value={{ start: from, end: to }}
            onChange={(r) => {
              setFrom(r.start);
              setTo(r.end);
            }}
            locale={locale}
            weekdays={t.calendar.weekdays}
            labels={{ previous: t.common.prevMonth, next: t.common.nextMonth }}
            min={today}
            isOff={isOff}
          />
          <p className="text-xs text-text-muted">{t.leave.dragHint}</p>
          <p className="rounded-md bg-primary-soft px-3 py-2 text-sm font-semibold tabular-nums">
            {formatDateRange(from, to, locale)} · {format(t.leave.workingDays, { n: oneDay && length !== "FULL" ? "½" : workingDays })}
          </p>
        </div>
        {oneDay && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-semibold">{t.leave.length}</legend>
            <RadioGroup value={length} onValueChange={setLength} className="flex flex-col gap-2.5">
              {[
                ["FULL", t.leave.fullDay],
                ["FIRST", t.leave.firstHalf],
                ["SECOND", t.leave.secondHalf],
              ].map(([value, label]) => (
                <label key={value} className="flex cursor-pointer items-center gap-3 text-sm">
                  <RadioItem value={value!} />
                  {label}
                </label>
              ))}
            </RadioGroup>
          </fieldset>
        )}
        <FormField label={t.common.reason} labelSuffix={t.common.optional}>
          <Textarea name="reason" rows={2} placeholder={t.leave.reasonPlaceholder} />
        </FormField>
        <p className="rounded-md bg-surface-muted px-3 py-2.5 text-xs text-text-muted">{t.leave.rules}</p>
        <Button type="submit" size="lg" loading={busy} disabled={!formDirty}>
          {t.leave.submit}
        </Button>
      </form>
    </Dialog>
  );
}
