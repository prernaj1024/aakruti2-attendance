"use client";

import { useState, type FormEvent } from "react";
import type { NightReportResponse, NightReportRow } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  DataTable,
  Dialog,
  EmptyState,
  FormField,
  Input,
  Moon,
  StatCard,
  StatusPill,
  Textarea,
  type DataTableColumn,
} from "@aakruti/ui";
import { MonthSwitcher } from "@/components/month-switcher";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { formatDate, formatRupees, formatTime } from "./format";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; currentMonth: string };
type Filter = "all" | "paid" | "review";

const needsReview = (r: NightReportRow) => r.autoClosed && r.nightPayPaise === 0 && !r.note;

/** Night-shift report: every night this month, who turned it on, the pay — editable until the month is locked. */
export function NightReport({ t, locale, currentMonth }: Props) {
  const [month, setMonth] = useState(currentMonth);
  const { data, error, reload } = useApiData<NightReportResponse>(t, `/night-shifts?month=${month}`);
  const [editing, setEditing] = useState<NightReportRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const rows = (data?.rows ?? []).filter((r) => (filter === "paid" ? r.nightPayPaise > 0 : filter === "review" ? needsReview(r) : true));

  const columns: DataTableColumn<NightReportRow>[] = [
    { id: "who", header: t.night.colStaff, cell: (r) => <span className="font-semibold">{r.user.name}</span> },
    { id: "date", header: t.night.colDate, cell: (r) => formatDate(r.workDate, locale, { weekday: "short", day: "numeric", month: "short" }) },
    { id: "in", header: t.night.colIn, cell: (r) => <span className="tabular-nums">{formatTime(r.checkInAt, locale)}</span> },
    {
      id: "out",
      header: t.night.colOut,
      cell: (r) => (
        <span className="flex flex-col gap-1">
          <span className="tabular-nums">{r.checkOutAt ? formatTime(r.checkOutAt, locale) : "—"}</span>
          {needsReview(r) && (
            <StatusPill tone="warning" size="sm" dot={false}>
              {t.night.autoClosed}
            </StatusPill>
          )}
        </span>
      ),
    },
    {
      id: "setBy",
      header: t.night.colSetBy,
      cell: (r) => <span className="text-text-muted">{r.setBy === "ADMIN" ? t.night.byAdmin : t.night.byStaff}</span>,
    },
    {
      id: "pay",
      header: t.night.colPay,
      align: "right",
      cell: (r) => (
        <span className="flex flex-col items-end">
          <span className="font-bold tabular-nums">{formatRupees(r.nightPayPaise, locale)}</span>
          {r.note && <span className="max-w-48 truncate text-xs text-text-muted italic">{r.note}</span>}
        </span>
      ),
    },
    {
      id: "edit",
      header: <span className="sr-only">{t.night.edit}</span>,
      align: "right",
      cell: (r) =>
        data?.locked ? null : (
          <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>
            {t.night.edit}
          </Button>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <MonthSwitcher value={month} onChange={setMonth} locale={locale} max={currentMonth} labels={{ previous: t.common.prevMonth, next: t.common.nextMonth }} />
      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {data?.locked && <Alert tone="info">{t.night.locked}</Alert>}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatCard value={data?.totals.nights ?? "–"} label={t.night.nights} tone="night" onClick={() => setFilter("all")} selected={filter === "all"} />
        <StatCard value={data?.totals.paidNights ?? "–"} label={t.night.paidNights} onClick={() => setFilter("paid")} selected={filter === "paid"} />
        <StatCard value={data ? formatRupees(data.totals.paise, locale) : "–"} label={t.night.total} />
        <StatCard
          value={data?.totals.needsReview ?? "–"}
          label={t.night.review}
          tone={data && data.totals.needsReview > 0 ? "warning" : undefined}
          onClick={() => setFilter("review")}
          selected={filter === "review"}
        />
      </div>
      <DataTable
        caption={t.night.title}
        columns={columns}
        rows={rows}
        rowKey={(r) => r.sessionId}
        minWidth={780}
        toolbar={
          <span className="text-sm font-semibold">
            {filter === "paid" ? t.night.paidNights : filter === "review" ? t.night.review : t.night.nights} · {rows.length}
          </span>
        }
        empty={<EmptyState icon={<Moon className="size-6" aria-hidden />} title={filter === "all" ? t.night.empty : t.night.emptyFilter} />}
      />
      <EditPayDialog
        t={t}
        locale={locale}
        row={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          setNotice(t.night.saved);
          void reload();
        }}
      />
    </div>
  );
}

function EditPayDialog({
  t,
  locale,
  row,
  onClose,
  onSaved,
}: {
  t: Messages;
  locale: Locale;
  row: NightReportRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!row) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/night-shifts/${row.sessionId}/pay`, { body: { rupees: Number(f.get("rupees") ?? 0), note: String(f.get("note") ?? "") } });
      onSaved();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={row !== null}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
      title={row ? format(t.night.editTitle, { name: row.user.name, date: formatDate(row.workDate, locale) }) : ""}
      description={t.night.editHint}
      closeLabel={t.common.close}
    >
      {row && (
        <form ref={watchForm} key={row.sessionId} onSubmit={submit} method="post" className="flex flex-col gap-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <FormField label={t.night.rupees}>
            <Input name="rupees" type="number" inputMode="numeric" min={0} step={10} defaultValue={row.nightPayPaise / 100} className="font-en" />
          </FormField>
          <FormField label={t.common.note}>
            <Textarea name="note" rows={2} defaultValue={row.note ?? ""} placeholder={t.night.notePlaceholder} />
          </FormField>
          <Button type="submit" loading={busy} disabled={!formDirty}>
            {t.common.save}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
