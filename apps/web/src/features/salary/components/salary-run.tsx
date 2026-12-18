"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { SalaryLineView, SalaryRunResponse } from "@aakruti/core/salary";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Dialog,
  Download,
  EmptyState,
  FileSpreadsheet,
  FormField,
  IconButton,
  Input,
  Lock,
  Plus,
  StatCard,
  StatusPill,
  Trash2,
  Users,
  Wallet,
  type DataTableColumn,
} from "@aakruti/ui";
import { MonthSwitcher } from "@/components/month-switcher";
import { formatMonth } from "@/features/attendance/components/format";
import { formatRupees } from "@/features/attendance/components/format";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { Tabs } from "@/components/tabs";
import { ImportPanel } from "@/features/import/components/import-panel";
import { PayslipBreakdown } from "./payslip-breakdown";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; currentMonth: string; defaultMonth: string };

/** Monthly salary run: live sheet while open, adjustments, lock, Excel and payslip PDFs. */
export function SalaryRun({ t, locale, currentMonth, defaultMonth }: Props) {
  const [month, setMonth] = useState(defaultMonth);
  const { data, error, reload, setData } = useApiData<SalaryRunResponse>(t, `/salary?month=${month}`);
  const [detail, setDetail] = useState<string | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  // Opened from the row's "+ Bonus" button: jump straight to the bonus form.
  const [bonusFirst, setBonusFirst] = useState(false);
  const [locking, setLocking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const rupees = (p: number) => formatRupees(p, locale);
  const locked = data?.status === "LOCKED";
  const line = data?.lines.find((l) => l.userId === detail) ?? null;

  const columns: DataTableColumn<SalaryLineView>[] = [
    {
      id: "who",
      header: t.salary.colStaff,
      cell: (l) => (
        <span className="flex flex-col">
          <span className="font-semibold">{l.name}</span>
          <span className="text-xs text-text-muted">{l.designation ?? ""}</span>
        </span>
      ),
    },
    {
      id: "base",
      header: t.salary.colBase,
      align: "right",
      cell: (l) => (l.breakdown ? <span className="tabular-nums">{rupees(l.breakdown.basePaise)}</span> : null),
    },
    {
      id: "ded",
      header: t.salary.colDeductions,
      align: "right",
      cell: (l) =>
        l.breakdown ? (
          <span className={l.breakdown.deductionPaise ? "text-status-danger tabular-nums" : "text-text-muted tabular-nums"}>
            {l.breakdown.deductionPaise ? `− ${rupees(l.breakdown.deductionPaise)}` : "—"}
          </span>
        ) : null,
    },
    {
      id: "night",
      header: t.salary.colNight,
      align: "right",
      cell: (l) =>
        l.breakdown ? (
          <span className={l.breakdown.nightPayPaise ? "text-status-success tabular-nums" : "text-text-muted tabular-nums"}>
            {l.breakdown.nightPayPaise ? `+ ${rupees(l.breakdown.nightPayPaise)}` : "—"}
          </span>
        ) : null,
    },
    {
      id: "adj",
      header: t.salary.colAdjust,
      align: "right",
      cell: (l) =>
        l.breakdown && l.breakdown.adjustmentPaise ? (
          <span className="tabular-nums">{`${l.breakdown.adjustmentPaise > 0 ? "+" : "−"} ${rupees(Math.abs(l.breakdown.adjustmentPaise))}`}</span>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
    {
      id: "net",
      header: t.salary.colNet,
      align: "right",
      cell: (l) =>
        l.breakdown ? (
          <span className="text-md font-extrabold tabular-nums">{rupees(l.breakdown.netPaise)}</span>
        ) : (
          <Link href={`/${locale}/admin/staff/${l.userId}`} className="text-sm font-semibold text-status-danger">
            {t.salary.setSalary}
          </Link>
        ),
    },
    {
      id: "open",
      header: <span className="sr-only">{t.salary.details}</span>,
      align: "right",
      cell: (l) =>
        l.breakdown ? (
          <span className="flex justify-end gap-2">
            {!locked && (
              <Button
                size="sm"
                leadingIcon={<Plus className="size-4" aria-hidden />}
                aria-label={`${t.salary.bonusBtn} · ${l.name}`}
                onClick={() => {
                  setBonusFirst(true);
                  setDetail(l.userId);
                }}
              >
                {t.salary.bonusBtn}
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setBonusFirst(false);
                setDetail(l.userId);
              }}
            >
              {t.salary.details}
            </Button>
          </span>
        ) : null,
    },
  ];

  const statusPill =
    data?.status === "LOCKED" ? (
      <StatusPill tone="success">{t.salary.statusLocked}</StatusPill>
    ) : data?.status === "DRAFT" ? (
      <StatusPill tone="warning">{t.salary.statusDraft}</StatusPill>
    ) : data ? (
      <StatusPill tone="neutral">{t.salary.statusNotStarted}</StatusPill>
    ) : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <MonthSwitcher
            value={month}
            onChange={(m) => {
              setMonth(m);
              setNotice(null);
            }}
            locale={locale}
            max={currentMonth}
            labels={{ previous: t.common.prevMonth, next: t.common.nextMonth }}
          />
          {statusPill}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <a href={`/api/v1/salary/${month}/export`} download>
              <FileSpreadsheet className="size-4" aria-hidden />
              {t.salary.export}
            </a>
          </Button>
          <Button variant="secondary" leadingIcon={<Users className="size-4" aria-hidden />} onClick={() => setBulkOpen(true)} disabled={!data}>
            {t.salary.bulkAdd}
          </Button>
          {!locked && (
            <Button leadingIcon={<Lock className="size-4" aria-hidden />} onClick={() => setLocking(true)} disabled={!data || data.inProgress}>
              {t.salary.lock}
            </Button>
          )}
        </div>
      </div>

      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      {data?.inProgress && <Alert tone="info">{t.salary.inProgress}</Alert>}
      {locked && <Alert tone="info">{format(t.salary.lockedNoBonus, { month: formatMonth(month, locale) })}</Alert>}
      {data && data.totals.missingSalary > 0 && <Alert tone="warning">{format(t.salary.missing, { n: data.totals.missingSalary })}</Alert>}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatCard value={data ? rupees(data.totals.net) : "–"} label={t.salary.net} tone="success" />
        <StatCard value={data ? rupees(data.totals.deductions) : "–"} label={t.salary.deductions} />
        <StatCard value={data ? rupees(data.totals.night) : "–"} label={t.salary.nightPay} tone="night" />
        <StatCard value={data?.totals.staff ?? "–"} label={t.salary.staffCount} />
      </div>

      <DataTable
        caption={t.salary.title}
        columns={columns}
        rows={data?.lines ?? []}
        rowKey={(l) => l.userId}
        minWidth={820}
        empty={<EmptyState icon={<Wallet className="size-6" aria-hidden />} title={t.staff.empty} />}
      />

      <Dialog open={line !== null} onOpenChange={(o) => !o && setDetail(null)} title={line ? `${line.name} · ${formatMonth(month, locale)}` : ""} closeLabel={t.common.close} variant="sheet">
        {line?.breakdown && (
          <div className="flex flex-col gap-5">
            {bonusFirst && !locked && <Adjustments t={t} locale={locale} month={month} line={line} locked={locked} focus onChange={() => void reload()} />}
            <PayslipBreakdown t={t} locale={locale} b={line.breakdown} adjustments={line.adjustments} />
            {!(bonusFirst && !locked) && <Adjustments t={t} locale={locale} month={month} line={line} locked={locked} onChange={() => void reload()} />}
            {locked && (
              <Button asChild variant="secondary">
                <a href={`/api/v1/payslips/${month}/pdf?userId=${line.userId}`} download>
                  <Download className="size-4" aria-hidden />
                  {t.salary.pdf}
                </a>
              </Button>
            )}
          </div>
        )}
      </Dialog>

      {data && (
        <BulkAdjustDialog
          t={t}
          month={month}
          locked={locked}
          lines={data.lines.filter((l) => l.breakdown)}
          open={bulkOpen}
          onClose={() => setBulkOpen(false)}
          onDone={(count) => {
            setBulkOpen(false);
            setNotice({ tone: "success", text: format(t.salary.bulkDone, { n: count }) });
            void reload();
          }}
          onImported={() => void reload()}
        />
      )}

      <ConfirmDialog
        open={locking}
        onOpenChange={setLocking}
        title={format(t.salary.lockTitle, { month: formatMonth(month, locale) })}
        description={format(t.salary.lockBody, { month: formatMonth(month, locale) })}
        confirmLabel={t.salary.lock}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        tone="danger"
        loading={busy}
        onConfirm={async () => {
          setBusy(true);
          try {
            setData(await api<SalaryRunResponse>(`/salary/${month}/lock`, { method: "POST" }));
            setNotice({ tone: "success", text: format(t.salary.locked, { month: formatMonth(month, locale) }) });
          } catch (err) {
            setNotice({ tone: "danger", text: errorMessage(t, err) });
          } finally {
            setBusy(false);
            setLocking(false);
          }
        }}
      />
    </div>
  );
}

function Adjustments({
  t,
  locale,
  month,
  line,
  locked,
  focus = false,
  onChange,
}: {
  t: Messages;
  locale: Locale;
  month: string;
  line: SalaryLineView;
  locked: boolean;
  /** Put the cursor in the amount box (opened with "+ Bonus"). */
  focus?: boolean;
  onChange: () => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [kind, setKind] = useState<"bonus" | "deduction">("bonus");

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const amount = Math.abs(Number(f.get("amount") ?? 0));
      await api(`/salary/${month}/adjustments`, {
        body: { userId: line.userId, amountRupees: kind === "bonus" ? amount : -amount, note: String(f.get("note") ?? "") },
      });
      setFormKey((k) => k + 1);
      onChange();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="border-b border-border pb-2 text-xs font-bold tracking-wide text-text-muted uppercase">{t.salary.adjustments}</h3>
      {line.adjustments.length === 0 && <p className="text-sm text-text-muted">{t.salary.noAdjustments}</p>}
      {line.adjustments.map((a) => (
        <div key={a.id} className="flex items-center gap-3">
          <span className="flex-1 text-sm">{a.note}</span>
          <span className={a.amountPaise >= 0 ? "font-semibold text-status-success tabular-nums" : "font-semibold text-status-danger tabular-nums"}>
            {`${a.amountPaise >= 0 ? "+" : "−"} ${formatRupees(Math.abs(a.amountPaise), locale)}`}
          </span>
          {!locked && (
            <IconButton
              aria-label={`${t.common.delete} ${a.note}`}
              variant="ghost"
              icon={<Trash2 className="size-4" aria-hidden />}
              onClick={async () => {
                try {
                  await api(`/salary/adjustments/${a.id}`, { method: "DELETE" });
                  onChange();
                } catch (err) {
                  setError(errorMessage(t, err));
                }
              }}
            />
          )}
        </div>
      ))}
      {locked && <p className="text-sm text-text-muted">{t.salary.lockedNoBonusShort}</p>}
      {!locked && (
        <form ref={watchForm} key={formKey} onSubmit={add} method="post" className="flex flex-col gap-3 rounded-lg bg-surface-muted p-3" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <div role="radiogroup" aria-label={t.salary.adjustments} className="grid grid-cols-2 gap-1 rounded-full bg-surface p-1">
            {(["bonus", "deduction"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={
                  kind === k
                    ? `h-9 cursor-pointer rounded-full text-sm font-bold ${k === "bonus" ? "bg-status-success-solid text-white" : "bg-status-danger-solid text-white"}`
                    : "h-9 cursor-pointer rounded-full text-sm font-semibold text-text-muted hover:text-text"
                }
              >
                {k === "bonus" ? t.salary.kindBonus : t.salary.kindDeduction}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[130px_1fr] gap-3">
            <FormField label={t.salary.amount}>
              <Input name="amount" type="number" inputMode="numeric" min="1" step="1" autoFocus={focus} className="font-en" />
            </FormField>
            <FormField label={t.common.note}>
              <Input name="note" placeholder={kind === "bonus" ? t.salary.notePlaceholder : t.salary.notePlaceholderCut} />
            </FormField>
          </div>
          <Button type="submit" size="sm" loading={busy} disabled={!formDirty} className="self-start">
            {kind === "bonus" ? t.salary.addBonus : t.salary.addDeduction}
          </Button>
        </form>
      )}
    </section>
  );
}

/** One bonus or deduction for many people at once (e.g. a Diwali bonus for everyone). */
function BulkAdjustDialog({
  t,
  month,
  locked,
  lines,
  open,
  onClose,
  onDone,
  onImported,
}: {
  t: Messages;
  month: string;
  /** Locked month: only the Excel import (past records) is offered. */
  locked: boolean;
  lines: SalaryLineView[];
  open: boolean;
  onClose: () => void;
  onDone: (count: number) => void;
  /** An Excel import saved something (the sheet should reload). */
  onImported: () => void;
}) {
  const [tab, setTab] = useState<"import" | "same">("import");
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const [kind, setKind] = useState<"bonus" | "deduction">("bonus");
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const all = picked.length === lines.length && lines.length > 0;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (picked.length === 0) return setError(t.salary.pickStaff);
    const amount = Math.abs(Number(f.get("amount") ?? 0));
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ count: number }>(`/salary/${month}/adjustments/bulk`, {
        body: { userIds: picked, amountRupees: kind === "bonus" ? amount : -amount, note: String(f.get("note") ?? "") },
      });
      setPicked([]);
      onDone(res.count);
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
      title={t.salary.bulkAdd}
      closeLabel={t.common.close}
      size="lg"
    >
      <div className="flex flex-col gap-4">
      {!locked && (
        <Tabs
          label={t.salary.bulkAdd}
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "import", label: t.import.tab },
            { value: "same", label: t.salary.bulkTitle },
          ]}
        />
      )}
      {tab === "import" || locked ? (
        <ImportPanel t={t} onImported={onImported} />
      ) : (
      <form ref={watchForm} onSubmit={submit} method="post" className="flex flex-col gap-4" noValidate>
        {error && <Alert tone="danger">{error}</Alert>}
        <input type="hidden" name="people" value={picked.join(",")} />
        <div role="radiogroup" aria-label={t.salary.adjustments} className="grid grid-cols-2 gap-1 rounded-full bg-surface-muted p-1">
          {(["bonus", "deduction"] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={
                kind === k
                  ? `h-9 cursor-pointer rounded-full text-sm font-bold text-white ${k === "bonus" ? "bg-status-success-solid" : "bg-status-danger-solid"}`
                  : "h-9 cursor-pointer rounded-full text-sm font-semibold text-text-muted hover:text-text"
              }
            >
              {k === "bonus" ? t.salary.kindBonus : t.salary.kindDeduction}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[130px_1fr] gap-3">
          <FormField label={t.salary.amount}>
            <Input name="amount" type="number" inputMode="numeric" min="1" step="1" className="font-en" />
          </FormField>
          <FormField label={t.common.note}>
            <Input name="note" placeholder={kind === "bonus" ? t.salary.notePlaceholder : t.salary.notePlaceholderCut} />
          </FormField>
        </div>
        <fieldset className="flex flex-col gap-1 rounded-lg border border-border">
          <legend className="sr-only">{t.salary.pickStaff}</legend>
          <label className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 text-sm font-bold">
            <Checkbox checked={all} onCheckedChange={(c) => setPicked(c === true ? lines.map((l) => l.userId) : [])} />
            {t.salary.everyone} ({lines.length})
          </label>
          <div className="flex max-h-56 flex-col overflow-y-auto">
            {lines.map((l) => (
              <label key={l.userId} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-surface-muted">
                <Checkbox
                  checked={picked.includes(l.userId)}
                  onCheckedChange={(c) => setPicked((cur) => (c === true ? [...cur, l.userId] : cur.filter((id) => id !== l.userId)))}
                />
                <span className="flex-1">{l.name}</span>
                <span className="text-xs text-text-muted">{l.designation ?? ""}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" loading={busy} disabled={!formDirty || picked.length === 0}>
          {format(kind === "bonus" ? t.salary.bulkAddBonus : t.salary.bulkAddDeduction, { n: picked.length })}
        </Button>
        <p className="text-xs text-text-muted">{t.salary.bulkHint}</p>
      </form>
      )}
      </div>
    </Dialog>
  );
}
