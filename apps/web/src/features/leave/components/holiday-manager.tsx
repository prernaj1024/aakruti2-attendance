"use client";

import { useState, type FormEvent } from "react";
import type { HolidayListResponse, HolidayView } from "@aakruti/core/leave";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Check,
  Card,
  ConfirmDialog,
  Dialog,
  EmptyState,
  FormField,
  Gift,
  IconButton,
  Input,
  Lock,
  Plus,
  Skeleton,
  StatusPill,
  Trash2,
  cn,
} from "@aakruti/ui";
import { MonthSwitcher } from "@/components/month-switcher";
import { Tabs } from "@/components/tabs";
import { formatDate } from "@/features/attendance/components/format";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; today: string };
type Tab = "calendar" | "list";

const daysOf = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
};

/**
 * Holiday calendar. National holidays (26 Jan, 15 Aug, 2 Oct) are added for
 * everyone automatically; the admin adds festival holidays. All of them are
 * paid and apply to every staff member.
 */
export function HolidayManager({ t, locale, today }: Props) {
  const [tab, setTab] = useState<Tab>("calendar");
  const [month, setMonth] = useState(today.slice(0, 7));
  const year = month.slice(0, 4);
  const { data, error, reload } = useApiData<HolidayListResponse>(t, `/holidays?year=${year}`);
  const [adding, setAdding] = useState<{ date: string; name?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<HolidayView | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const byDate = new Map((data?.rows ?? []).map((h) => [h.date, h]));
  const festivalOn = new Map((data?.festivals ?? []).map((f) => [f.date, f]));
  const festivalName = (f: { name: string; nameHi: string }) => (locale === "hi" ? f.nameHi : f.name);
  const openFestivals = data?.festivals.filter((f) => !f.isHoliday).length ?? 0;

  async function addAllFestivals() {
    setBusy(true);
    try {
      const res = await api<{ added: number }>("/holidays/festivals", { body: { year } });
      setNotice({ tone: "success", text: format(t.holidays.festivalsAdded, { n: res.added }) });
      void reload();
    } catch (err) {
      setNotice({ tone: "danger", text: errorMessage(t, err) });
    } finally {
      setBusy(false);
    }
  }
  const weekdays = t.calendar.weekdays.split(",");
  const dates = daysOf(month);
  const lead = new Date(`${dates[0]}T00:00:00Z`).getUTCDay();
  const national = data?.rows.filter((h) => h.kind === "NATIONAL").length ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <Alert tone="info">{t.holidays.nationalHint}</Alert>
      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          label={t.holidays.title}
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "calendar", label: t.holidays.tabCalendar },
            { value: "list", label: t.holidays.tabList },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          {openFestivals > 0 && (
            <Button variant="secondary" loading={busy} onClick={addAllFestivals}>
              {format(t.holidays.addAllFestivals, { year })}
            </Button>
          )}
          <Button leadingIcon={<Plus className="size-4" aria-hidden />} onClick={() => setAdding({ date: today })}>
            {t.holidays.add}
          </Button>
        </div>
      </div>

      {tab === "calendar" ? (
        <Card className="flex flex-col gap-4 rounded-2xl p-4 sm:p-6">
          <MonthSwitcher
            value={month}
            onChange={setMonth}
            locale={locale}
            labels={{ previous: t.common.prevMonth, next: t.common.nextMonth }}
            className="justify-center"
          />
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-text-muted">
            {weekdays.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          {!data ? (
            <Skeleton className="aspect-[7/5] w-full" />
          ) : (
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: lead }, (_, i) => (
                <span key={`l${i}`} />
              ))}
              {dates.map((d) => {
                const h = byDate.get(d);
                const fest = !h ? festivalOn.get(d) : undefined;
                const sunday = new Date(`${d}T00:00:00Z`).getUTCDay() === 0;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      h
                        ? h.kind === "FESTIVAL"
                          ? setRemoving(h)
                          : setNotice({ tone: "success", text: `${h.name} — ${t.holidays.national}` })
                        : setAdding({ date: d, name: fest?.name })
                    }
                    title={h ? h.name : fest ? `${festivalName(fest)} — ${t.holidays.makeHoliday}` : format(t.holidays.addOn, { date: formatDate(d, locale) })}
                    className={cn(
                      "flex min-h-20 cursor-pointer flex-col items-start gap-1 rounded-lg border p-2 text-left transition-colors",
                      h?.kind === "NATIONAL" && "border-transparent bg-day-holiday text-day-holiday-fg",
                      h?.kind === "FESTIVAL" && "border-transparent bg-primary text-primary-text",
                      fest && "border-2 border-dashed border-primary bg-primary-soft",
                      !h && !fest && sunday && "border-transparent bg-day-off text-day-off-fg",
                      !h && !fest && !sunday && "border-border bg-surface hover:bg-surface-muted",
                      d === today && "ring-2 ring-text ring-offset-1",
                    )}
                  >
                    <span className="text-sm font-bold tabular-nums">{Number(d.slice(8))}</span>
                    {h && <span className="line-clamp-2 text-[11px] leading-tight font-semibold">{h.name}</span>}
                    {fest && <span className="line-clamp-2 text-[11px] leading-tight font-semibold text-text">{festivalName(fest)}</span>}
                  </button>
                );
              })}
            </div>
          )}
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5 border-t border-border pt-3 text-xs text-text-muted">
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-sm bg-day-holiday" />
              {t.holidays.national}
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-sm bg-primary" />
              {t.holidays.festival}
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-sm border-2 border-dashed border-primary bg-primary-soft" />
              {t.holidays.festivalNotHoliday}
            </li>
            <li className="flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-sm bg-day-off" />
              {t.dayStatus.off}
            </li>
            <li className="ml-auto">{t.holidays.tapToAdd}</li>
          </ul>
        </Card>
      ) : (
        <Card className="flex flex-col overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
            <MonthSwitcher
              mode="year"
              value={year}
              onChange={(y) => setMonth(`${y}-${month.slice(5)}`)}
              locale={locale}
              labels={{ previous: t.common.prevYear, next: t.common.nextYear }}
            />
            {data && (
              <span className="text-sm text-text-muted">
                {format(t.holidays.count, { n: data.rows.length })} · {format(t.holidays.nationalCount, { n: national })}
              </span>
            )}
          </div>
          {!data ? (
            <Skeleton className="m-4 h-48" />
          ) : data.rows.length === 0 ? (
            <EmptyState icon={<Gift className="size-6" aria-hidden />} title={format(t.holidays.empty, { year })} />
          ) : (
            <ul className="divide-y divide-border">
              {data.rows.map((h) => (
                <li key={h.id} className="flex items-center gap-4 px-5 py-3">
                  <span
                    className={cn(
                      "flex w-14 shrink-0 flex-col items-center rounded-lg py-1.5",
                      h.kind === "NATIONAL" ? "bg-day-holiday text-day-holiday-fg" : "bg-primary-soft",
                    )}
                  >
                    <span className="text-lg leading-none font-extrabold tabular-nums">{Number(h.date.slice(8))}</span>
                    <span className="text-[11px] font-semibold uppercase">{formatDate(h.date, locale, { month: "short" })}</span>
                  </span>
                  <span className="flex flex-1 flex-col">
                    <span className="font-semibold">{h.name}</span>
                    <span className="text-xs text-text-muted">{formatDate(h.date, locale, { weekday: "long" })}</span>
                  </span>
                  <StatusPill tone={h.kind === "NATIONAL" ? "night" : "warning"} size="sm" dot={false}>
                    {h.kind === "NATIONAL" ? t.holidays.national : t.holidays.festival}
                  </StatusPill>
                  {h.kind === "NATIONAL" ? (
                    <span className="inline-flex size-11 items-center justify-center text-text-muted" title={t.holidays.nationalLocked}>
                      <Lock className="size-4" aria-label={t.holidays.nationalLocked} />
                    </span>
                  ) : (
                    <IconButton aria-label={`${t.common.delete} ${h.name}`} icon={<Trash2 className="size-4" aria-hidden />} variant="ghost" onClick={() => setRemoving(h)} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {tab === "list" && data && data.festivals.length > 0 && (
        <Card className="flex flex-col overflow-hidden rounded-2xl">
          <div className="flex flex-col gap-1 border-b border-border px-5 py-4">
            <h2 className="text-md font-bold">{format(t.holidays.festivalsTitle, { year })}</h2>
            <p className="text-sm text-text-muted">{t.holidays.festivalsHint}</p>
          </div>
          <ul className="divide-y divide-border">
            {data.festivals.map((f) => (
              <li key={f.date} className="flex items-center gap-4 px-5 py-3">
                <span className="w-24 shrink-0 text-sm font-semibold tabular-nums">{formatDate(f.date, locale, { day: "numeric", month: "short" })}</span>
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">{festivalName(f)}</span>
                  <span className="text-xs text-text-muted">
                    {formatDate(f.date, locale, { weekday: "long" })}
                    {f.moon && ` · ${t.holidays.moonNote}`}
                  </span>
                </span>
                {f.isHoliday ? (
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-status-success">
                    <Check className="size-4" aria-hidden />
                    {t.holidays.isHoliday}
                  </span>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setAdding({ date: f.date, name: f.name })}>
                    {t.holidays.makeHoliday}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <AddHolidayDialog
        t={t}
        target={adding}
        onClose={() => setAdding(null)}
        onAdded={(date) => {
          setAdding(null);
          setNotice({ tone: "success", text: t.holidays.added });
          setMonth(date.slice(0, 7));
          void reload();
        }}
      />

      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={removing ? format(t.holidays.deleteTitle, { name: removing.name }) : ""}
        description={removing ? formatDate(removing.date, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : undefined}
        confirmLabel={t.common.delete}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        tone="danger"
        onConfirm={async () => {
          if (!removing) return;
          try {
            await api(`/holidays/${removing.id}`, { method: "DELETE" });
            void reload();
          } catch (err) {
            setNotice({ tone: "danger", text: errorMessage(t, err) });
          } finally {
            setRemoving(null);
          }
        }}
      />
    </div>
  );
}

function AddHolidayDialog({
  t,
  target,
  onClose,
  onAdded,
}: {
  t: Messages;
  target: { date: string; name?: string } | null;
  onClose: () => void;
  onAdded: (date: string) => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const d = String(f.get("date") ?? "");
    setBusy(true);
    setError(null);
    try {
      await api("/holidays", { body: { date: d, name: String(f.get("name") ?? "") } });
      onAdded(d);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
      title={t.holidays.add}
      description={t.holidays.appliesAll}
      closeLabel={t.common.close}
    >
      {target && (
        <form ref={watchForm} key={`${target.date}-${target.name ?? ""}`} onSubmit={add} method="post" className="flex flex-col gap-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <FormField label={t.common.date}>
            <Input name="date" type="date" defaultValue={target.date} required className="font-en" />
          </FormField>
          <FormField label={t.holidays.name}>
            <Input name="name" defaultValue={target.name ?? ""} placeholder={t.holidays.namePlaceholder} required autoFocus />
          </FormField>
          <Button type="submit" loading={busy} disabled={!formDirty && !target.name} leadingIcon={<Plus className="size-4" aria-hidden />}>
            {t.holidays.add}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
