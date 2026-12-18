"use client";

import { useState, type FormEvent } from "react";
import { WAIVABLE_FLAGS, type CorrectionListResponse, type CorrectionView, type DayCell, type WaivableFlag, type WeekGridResponse } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Avatar,
  Button,
  Card,
  Check,
  Checkbox,
  ChevronLeft,
  ChevronRight,
  cn,
  DataTable,
  Dialog,
  EmptyState,
  FilterChips,
  FormField,
  Input,
  Moon,
  Pagination,
  Pencil,
  Search,
  Select,
  Skeleton,
  StatusPill,
  Textarea,
  type DataTableColumn,
} from "@aakruti/ui";
import { DecisionDialog } from "@/components/decision-dialog";
import { Tabs } from "@/components/tabs";
import { ClockToggle, TimeField } from "@/components/time-field";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { dayCellClass, flagText, LEGEND } from "./day-status";
import { addDaysTo, clockOf, formatDate, formatTime, formatTimeShort } from "./format";
import { useDirtyForm } from "@/lib/use-dirty-form";

type Props = { t: Messages; locale: Locale; today: string; initialTab: "grid" | "corrections" };
type Row = WeekGridResponse["rows"][number];
type ManualTarget = { userId?: string; date?: string; cell?: DayCell };

/** Admin attendance: week / month grid for everyone, correction requests, manual entry. */
export function AdminAttendance({ t, locale, today, initialTab }: Props) {
  const [tab, setTab] = useState(initialTab);
  const [manual, setManual] = useState<ManualTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [gridVersion, setGridVersion] = useState(0);
  const pending = useApiData<CorrectionListResponse>(t, `/corrections?status=PENDING&v=${gridVersion}`);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          label={t.adminAttendance.title}
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "grid", label: t.adminAttendance.tabWeek },
            { value: "corrections", label: t.adminAttendance.tabCorrections, badge: pending.data?.counts.pending },
          ]}
        />
        <Button leadingIcon={<Pencil className="size-4" aria-hidden />} onClick={() => setManual({})}>
          {t.adminAttendance.manualEntry}
        </Button>
      </div>
      {notice && <Alert tone="success">{notice}</Alert>}
      {tab === "grid" ? (
        <WeekGrid t={t} locale={locale} today={today} version={gridVersion} onCell={(row, cell) => setManual({ userId: row.userId, date: cell.date, cell })} />
      ) : (
        <Corrections
          t={t}
          locale={locale}
          onDecided={() => {
            setGridVersion((v) => v + 1);
            setNotice(t.adminAttendance.decided);
          }}
        />
      )}
      <ManualEntryDialog
        t={t}
        today={today}
        target={manual}
        onClose={() => setManual(null)}
        onSaved={() => {
          setManual(null);
          setNotice(t.adminAttendance.saved);
          setGridVersion((v) => v + 1);
        }}
      />
    </div>
  );
}

type GridView = "week" | "month";

/** Admin attendance grid: one week (with times) or a whole month (colour codes), with a month / year / date jump. */
function WeekGrid({
  t,
  locale,
  today,
  version,
  onCell,
}: {
  t: Messages;
  locale: Locale;
  today: string;
  version: number;
  onCell: (row: Row, cell: DayCell) => void;
}) {
  const thisWeek = mondayOf(today);
  const thisMonth = today.slice(0, 7);
  const [view, setView] = useState<GridView>("week");
  const [start, setStart] = useState(thisWeek);
  const [month, setMonth] = useState(thisMonth);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const { data, error } = useApiData<WeekGridResponse>(
    t,
    `/attendance/grid?${new URLSearchParams({ ...(view === "week" ? { start } : { month }), q, page: String(page), v: String(version) })}`,
    q ? 300 : 0,
  );
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  // The month a week belongs to is the month of its Thursday.
  const shownMonth = view === "week" ? minOf(addDaysTo(start, 3).slice(0, 7), thisMonth) : month;
  const goWeek = (s: string) => {
    setStart(minOf(s, thisWeek));
    setPage(1);
  };
  const goMonth = (m: string) => {
    const capped = minOf(m, thisMonth);
    setMonth(capped);
    if (view === "week") goWeek(mondayOf(addDaysTo(`${capped}-01`, 3)));
    setPage(1);
  };
  const goDate = (d: string) => {
    if (!d) return;
    const day = minOf(d, today);
    setMonth(day.slice(0, 7));
    setStart(mondayOf(day));
    setPage(1);
  };
  const atLatest = view === "week" ? start >= thisWeek : month >= thisMonth;
  const label =
    view === "week"
      ? `${formatDate(start, locale, { day: "numeric", month: "short" })} – ${formatDate(addDaysTo(start, 6), locale, { day: "numeric", month: "short", year: "numeric" })}`
      : formatDate(`${month}-01`, locale, { month: "long", year: "numeric" });
  const firstYear = Number(thisMonth.slice(0, 4)) - 4;
  const years = Array.from({ length: Number(thisMonth.slice(0, 4)) - firstYear + 1 }, (_, i) => String(Number(thisMonth.slice(0, 4)) - i));
  const navBtn =
    "inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-border-strong bg-surface text-text hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40";
  const viewBtn = (on: boolean) =>
    cn("h-9 cursor-pointer rounded-full px-4 text-sm font-semibold", on ? "bg-primary text-primary-text" : "text-text-muted hover:text-text");

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <Card className="overflow-hidden rounded-xl">
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label={t.adminAttendance.viewLabel} className="flex rounded-full border border-border bg-surface-muted p-0.5">
                <button type="button" aria-pressed={view === "week"} className={viewBtn(view === "week")} onClick={() => setView("week")}>
                  {t.adminAttendance.viewWeek}
                </button>
                <button
                  type="button"
                  aria-pressed={view === "month"}
                  className={viewBtn(view === "month")}
                  onClick={() => {
                    setView("month");
                    setMonth(shownMonth);
                    setPage(1);
                  }}
                >
                  {t.adminAttendance.viewMonth}
                </button>
              </div>
              <button
                type="button"
                className={navBtn}
                aria-label={view === "week" ? t.adminAttendance.prevWeek : t.common.prevMonth}
                onClick={() => (view === "week" ? goWeek(addDaysTo(start, -7)) : goMonth(shiftMonth(month, -1)))}
              >
                <ChevronLeft className="size-5" aria-hidden />
              </button>
              <span className="min-w-44 text-center text-md font-bold tabular-nums" aria-live="polite">
                {label}
              </span>
              <button
                type="button"
                className={navBtn}
                aria-label={view === "week" ? t.adminAttendance.nextWeek : t.common.nextMonth}
                onClick={() => (view === "week" ? goWeek(addDaysTo(start, 7)) : goMonth(shiftMonth(month, 1)))}
                disabled={atLatest}
              >
                <ChevronRight className="size-5" aria-hidden />
              </button>
              {!atLatest && (
                <Button size="sm" variant="ghost" onClick={() => (view === "week" ? goWeek(thisWeek) : goMonth(thisMonth))}>
                  {view === "week" ? t.adminAttendance.thisWeek : t.adminAttendance.thisMonth}
                </Button>
              )}
            </div>
            <div className="w-full sm:w-64">
              <Input
                aria-label={t.common.search}
                placeholder={t.adminAttendance.searchPlaceholder}
                leadingIcon={<Search className="size-4" aria-hidden />}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-text-muted">{t.adminAttendance.goTo}</span>
            <Select
              aria-label={t.adminAttendance.pickMonth}
              className="h-9 w-36 text-sm"
              value={shownMonth.slice(5)}
              onChange={(e) => goMonth(`${shownMonth.slice(0, 4)}-${e.target.value}`)}
              options={Array.from({ length: 12 }, (_, i) => {
                const mm = String(i + 1).padStart(2, "0");
                return {
                  value: mm,
                  label: formatDate(`2000-${mm}-01`, locale, { month: "long" }),
                  disabled: `${shownMonth.slice(0, 4)}-${mm}` > thisMonth,
                };
              })}
            />
            <Select
              aria-label={t.adminAttendance.pickYear}
              className="h-9 w-24 text-sm"
              value={shownMonth.slice(0, 4)}
              onChange={(e) => goMonth(`${e.target.value}-${shownMonth.slice(5)}`)}
              options={years.map((y) => ({ value: y, label: y }))}
            />
            <Input
              type="date"
              aria-label={t.adminAttendance.pickDate}
              className="h-9 w-40 text-sm"
              max={today}
              value=""
              onChange={(e) => goDate(e.target.value)}
            />
          </div>
        </div>
        {!data ? (
          <Skeleton className="m-4 h-72" />
        ) : data.rows.length === 0 ? (
          <EmptyState title={t.board.empty} />
        ) : view === "week" ? (
          <WeekTable t={t} locale={locale} today={today} data={data} onCell={onCell} />
        ) : (
          <MonthTable t={t} locale={locale} today={today} data={data} onCell={onCell} />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
          <ul className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-text-muted" aria-label={t.adminAttendance.legend}>
            {LEGEND.map((s) => (
              <li key={s} className="flex items-center gap-1.5">
                <span aria-hidden className={cn("inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-sm px-0.5 text-[9px] font-bold", dayCellClass[s])}>
                  {view === "month" ? t.dayCode[s] : ""}
                </span>
                {t.dayStatus[s]}
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <Moon className="size-3" aria-hidden />
              {t.adminAttendance.nightKey}
            </li>
            <li className="flex items-center gap-1.5">
              <Check className="size-3" aria-hidden />
              {t.adminAttendance.adjusted}
            </li>
          </ul>
          <Pagination
            page={data?.page ?? 1}
            pageCount={pageCount}
            onPageChange={setPage}
            labels={{ previous: t.common.previous, next: t.common.next, nav: t.common.pages, page: (n) => format(t.common.page, { n }) }}
          />
        </div>
      </Card>
      <p className="text-xs text-text-muted">{t.adminAttendance.clickCell}</p>
    </div>
  );
}

type TableProps = { t: Messages; locale: Locale; today: string; data: WeekGridResponse; onCell: (row: Row, cell: DayCell) => void };

/** Hover text for a day: date, status, times and the admin's remark. */
function cellTitle(t: Messages, locale: Locale, cell: DayCell): string {
  return [
    formatDate(cell.date, locale, { weekday: "short", day: "numeric", month: "short" }),
    t.dayStatus[cell.status],
    cell.checkInAt ? `${formatTime(cell.checkInAt, locale)} – ${cell.checkOutAt ? formatTime(cell.checkOutAt, locale) : "…"}` : "",
    cell.holidayName ?? "",
    cell.waived.length > 0 ? t.adminAttendance.adjusted : "",
    cell.remark ? `${t.adminAttendance.remark}: ${cell.remark}` : "",
    cell.workNote ? `${t.calendar.workNote}: ${cell.workNote}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function StaffCell({ row, className }: { row: Row; className?: string }) {
  return (
    <th scope="row" className={cn("bg-surface px-4 py-1.5 text-left font-normal", className)}>
      <span className="flex items-center gap-2.5">
        <Avatar name={row.name} size="sm" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold text-text">{row.name}</span>
          <span className="truncate text-xs text-text-muted">{row.designation ?? ""}</span>
        </span>
      </span>
    </th>
  );
}

function WeekTable({ t, locale, today, data, onCell }: TableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] table-fixed border-collapse text-sm">
        <caption className="sr-only">{t.adminAttendance.title}</caption>
        <thead>
          <tr className="text-xs text-text-muted">
            <th scope="col" className="w-48 px-4 py-2 text-left font-semibold">
              {t.common.staff}
            </th>
            {data.dates.map((d) => (
              <th key={d} scope="col" className={cn("px-1 py-2 text-center font-semibold", d === today && "text-text")}>
                <span className="block">{formatDate(d, locale, { weekday: "short" })}</span>
                <span className={cn("mt-0.5 inline-flex size-6 items-center justify-center rounded-full tabular-nums", d === today && "bg-primary text-primary-text")}>
                  {Number(d.slice(8))}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.userId} className="border-t border-surface-muted">
              <StaffCell row={row} />
              {row.days.map((cell) => (
                <td key={cell.date} className="px-1 py-1">
                  <button
                    type="button"
                    disabled={cell.status === "not_employed" || cell.date > today}
                    onClick={() => onCell(row, cell)}
                    title={cell.status === "future" ? undefined : cellTitle(t, locale, cell)}
                    className={cn(
                      "relative flex h-12 w-full cursor-pointer flex-col items-center justify-center rounded-md px-1 text-center leading-tight hover:ring-2 hover:ring-primary disabled:cursor-default disabled:hover:ring-0",
                      dayCellClass[cell.status],
                      cell.status === "future" && "border border-dashed border-border",
                    )}
                  >
                    <span className="truncate text-xs font-bold">{cell.status === "future" ? "" : t.dayStatus[cell.status]}</span>
                    {cell.checkInAt ? (
                      <span className="mt-0.5 text-[10.5px] whitespace-nowrap tabular-nums opacity-80">
                        {formatTimeShort(cell.checkInAt, locale)}–{cell.checkOutAt ? formatTimeShort(cell.checkOutAt, locale) : "…"}
                      </span>
                    ) : (
                      cell.holidayName && <span className="mt-0.5 line-clamp-1 text-[10.5px] opacity-80">{cell.holidayName}</span>
                    )}
                    {cell.nightShift && <Moon className="absolute top-1 right-1 size-2.5" aria-label={t.adminAttendance.nightKey} />}
                    {cell.waived.length > 0 && <Check className="absolute top-1 left-1 size-2.5" strokeWidth={3} aria-label={t.adminAttendance.adjusted} />}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MonthTable({ t, locale, today, data, onCell }: TableProps) {
  const sticky = "sticky left-0 z-10";
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm" style={{ minWidth: 184 + data.dates.length * 30 + 112 }}>
        <caption className="sr-only">{t.adminAttendance.title}</caption>
        <thead>
          <tr className="text-[11px] text-text-muted">
            <th scope="col" className={cn(sticky, "w-46 bg-surface px-4 py-2 text-left text-xs font-semibold")}>
              {t.common.staff}
            </th>
            {data.dates.map((d) => (
              <th key={d} scope="col" className={cn("w-[30px] px-0 py-2 text-center font-semibold", d === today && "text-text")}>
                <span className="block">{formatDate(d, locale, { weekday: "narrow" })}</span>
                <span className={cn("mt-0.5 inline-flex size-5 items-center justify-center rounded-full tabular-nums", d === today && "bg-primary text-primary-text")}>
                  {Number(d.slice(8))}
                </span>
              </th>
            ))}
            <th scope="col" className="w-28 px-3 py-2 text-left text-xs font-semibold">
              {t.adminAttendance.colTotal}
            </th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.userId} className="border-t border-surface-muted">
              <StaffCell row={row} className={sticky} />
              {row.days.map((cell) => (
                <td key={cell.date} className="px-[1.5px] py-1">
                  <button
                    type="button"
                    disabled={cell.status === "not_employed" || cell.date > today}
                    onClick={() => onCell(row, cell)}
                    title={cell.status === "future" ? undefined : cellTitle(t, locale, cell)}
                    aria-label={cell.status === "future" ? undefined : cellTitle(t, locale, cell)}
                    className={cn(
                      "relative flex h-8 w-full cursor-pointer items-center justify-center rounded-[5px] text-[10px] font-bold hover:ring-2 hover:ring-primary disabled:cursor-default disabled:hover:ring-0",
                      dayCellClass[cell.status],
                      cell.status === "future" && "border border-dashed border-border",
                    )}
                  >
                    {t.dayCode[cell.status]}
                    {cell.nightShift && <Moon className="absolute top-0.5 right-0.5 size-2" aria-hidden />}
                    {cell.waived.length > 0 && <Check className="absolute bottom-0.5 left-0.5 size-2" strokeWidth={3} aria-hidden />}
                  </button>
                </td>
              ))}
              <td className="px-3 py-1 text-xs whitespace-nowrap tabular-nums text-text-muted">
                <span className="font-bold text-status-success">
                  {row.summary.present} {t.dayCode.present}
                </span>
                {" · "}
                <span className={cn(row.summary.absent > 0 && "font-bold text-status-danger")}>
                  {row.summary.absent} {t.dayCode.absent}
                </span>
                {" · "}
                {row.summary.leave} {t.dayCode.leave}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const minOf = (a: string, b: string) => (a < b ? a : b);

/** "2026-10" ± n months. */
function shiftMonth(month: string, n: number): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

/** Monday of the week a date falls in. */
function mondayOf(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDaysTo(date, -((dow + 6) % 7));
}

type Status = "PENDING" | "APPROVED" | "REJECTED";

function Corrections({ t, locale, onDecided }: { t: Messages; locale: Locale; onDecided: () => void }) {
  const [status, setStatus] = useState<Status>("PENDING");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const { data, error } = useApiData<CorrectionListResponse>(t, `/corrections?status=${status}&page=${page}&v=${version}`);
  const [deciding, setDeciding] = useState<{ c: CorrectionView; approve: boolean } | null>(null);
  const time = (iso: string | null) => (iso ? formatTime(iso, locale) : "—");

  const columns: DataTableColumn<CorrectionView>[] = [
    {
      id: "who",
      header: t.common.staff,
      cell: (c) => (
        <span className="flex flex-col">
          <span className="font-semibold">{c.user.name}</span>
          <span className="text-xs text-text-muted">{formatDate(c.workDate, locale, { weekday: "short", day: "numeric", month: "short" })}</span>
        </span>
      ),
    },
    {
      id: "asked",
      header: t.adminAttendance.requestedTimes,
      cell: (c) => (
        <span className="flex flex-col gap-1">
          {(c.requestedCheckIn || c.requestedCheckOut) && (
            <span className="font-semibold tabular-nums">
              {time(c.requestedCheckIn)} → {time(c.requestedCheckOut)}
            </span>
          )}
          {c.requestedFullDay && (
            <StatusPill tone="info" size="sm" dot={false}>
              {t.adminAttendance.fullDayAsked}
            </StatusPill>
          )}
        </span>
      ),
    },
    {
      id: "now",
      header: t.adminAttendance.currentTimes,
      cell: (c) =>
        c.current ? (
          <span className="flex flex-col gap-1">
            <span className="tabular-nums text-text-muted">
              {time(c.current.checkInAt)} → {time(c.current.checkOutAt)}
            </span>
            <span className="flex flex-wrap gap-1">
              {c.current.flags.map((f) => flagText(t, f)).filter(Boolean).map((f) => (
                <StatusPill key={f} tone="neutral" size="sm" dot={false}>
                  {f}
                </StatusPill>
              ))}
            </span>
          </span>
        ) : (
          <span className="text-text-muted">{t.adminAttendance.noRecord}</span>
        ),
    },
    { id: "reason", header: t.common.reason, cell: (c) => <span className="line-clamp-3 max-w-64 text-sm">{c.reason}</span> },
    {
      id: "actions",
      header: <span className="sr-only">{t.common.status}</span>,
      align: "right",
      cell: (c) =>
        c.status === "PENDING" ? (
          <span className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDeciding({ c, approve: false })}>
              {t.common.reject}
            </Button>
            <Button size="sm" variant="success" onClick={() => setDeciding({ c, approve: true })}>
              {t.common.approve}
            </Button>
          </span>
        ) : (
          <span className="text-sm text-text-muted italic">{c.decisionNote ?? ""}</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <FilterChips<Status>
        label={t.common.status}
        value={status}
        onChange={(v) => {
          setStatus(v);
          setPage(1);
        }}
        chips={[
          { value: "PENDING", label: t.common.pending, count: data?.counts.pending, tone: "warning" },
          { value: "APPROVED", label: t.common.approved, count: data?.counts.approved, tone: "success" },
          { value: "REJECTED", label: t.common.rejected, count: data?.counts.rejected, tone: "danger" },
        ]}
      />
      <DataTable
        caption={t.adminAttendance.tabCorrections}
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={(c) => c.id}
        minWidth={820}
        empty={<EmptyState title={t.adminAttendance.correctionsEmpty} />}
        footer={
          data && data.total > data.pageSize ? (
            <Pagination
              page={data.page}
              pageCount={Math.ceil(data.total / data.pageSize)}
              onPageChange={setPage}
              labels={{ previous: t.common.previous, next: t.common.next, nav: t.common.pages, page: (n) => format(t.common.page, { n }) }}
            />
          ) : undefined
        }
      />
      <DecisionDialog
        t={t}
        open={deciding !== null}
        onOpenChange={(o) => !o && setDeciding(null)}
        approve={deciding?.approve ?? true}
        title={deciding ? format(deciding.approve ? t.adminAttendance.approveTitle : t.adminAttendance.rejectTitle, { name: deciding.c.user.name }) : ""}
        description={deciding?.approve ? t.adminAttendance.approveBody : undefined}
        onDecide={async (note) => {
          if (!deciding) return;
          await api(`/corrections/${deciding.c.id}/decision`, { body: { approve: deciding.approve, note } });
          setVersion((v) => v + 1);
          onDecided();
        }}
      />
    </div>
  );
}

function ManualEntryDialog({
  t,
  today,
  target,
  onClose,
  onSaved,
}: {
  t: Messages;
  today: string;
  target: ManualTarget | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { bind: watchForm, dirty: formDirty } = useDirtyForm();
  const staff = useApiData<{ rows: { id: string; name: string }[] }>(t, target ? "/staff/options" : null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Controlled: the staff list loads after the dialog opens, so a default value alone wouldn't stick.
  const [userId, setUserId] = useState("");
  const [waive, setWaive] = useState<WaivableFlag[]>([]);
  const [openedFor, setOpenedFor] = useState<ManualTarget | null>(null);
  if (target !== openedFor) {
    setOpenedFor(target);
    setUserId(target?.userId ?? "");
    setWaive((target?.cell?.waived ?? []).filter((f): f is WaivableFlag => (WAIVABLE_FLAGS as readonly string[]).includes(f)));
    setError(null);
  }
  const toggleWaive = (flag: WaivableFlag, on: boolean) => setWaive((cur) => (on ? [...new Set([...cur, flag])] : cur.filter((f) => f !== flag)));

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api("/attendance/manual", {
        body: {
          userId,
          workDate: String(f.get("workDate") ?? ""),
          checkIn: String(f.get("checkIn") ?? ""),
          checkOut: String(f.get("checkOut") ?? ""),
          nightShift: f.get("nightShift") === "on",
          waive,
          reason: String(f.get("reason") ?? ""),
        },
      });
      onSaved();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  const cell = target?.cell;
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(o) => {
        if (!o) {
          setError(null);
          onClose();
        }
      }}
      title={t.adminAttendance.manualTitle}
      description={t.adminAttendance.manualHint}
      closeLabel={t.common.close}
      variant="sheet"
    >
      {target && (
        <form ref={watchForm} key={`${target.userId}-${target.date}`} onSubmit={submit} method="post" className="flex flex-col gap-4" noValidate>
          {error && <Alert tone="danger">{error}</Alert>}
          <FormField label={t.adminAttendance.staffMember}>
            <Select
              name="userId"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              placeholder={t.adminAttendance.chooseStaff}
              options={(staff.data?.rows ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
          </FormField>
          <FormField label={t.common.date}>
            <Input name="workDate" type="date" max={today} defaultValue={target.date ?? today} className="font-en" />
          </FormField>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">{t.clock.label}</span>
            <ClockToggle t={t} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <TimeField t={t} name="checkIn" label={t.adminAttendance.checkIn} defaultValue={clockOf(cell?.checkInAt ?? null) || "09:00"} />
            <TimeField
              t={t}
              name="checkOut"
              label={t.adminAttendance.checkOut}
              hint={t.adminAttendance.checkOutHint}
              defaultValue={clockOf(cell?.checkOutAt ?? null)}
              defaultPeriod="pm"
            />
          </div>
          <p className="-mt-2 text-xs text-text-muted">{t.adminAttendance.lateNightHint}</p>
          {cell?.workNote && (
            <p className="rounded-md bg-surface-muted px-3 py-2 text-sm">
              <span className="font-semibold">{t.calendar.workNote}: </span>
              {cell.workNote}
            </p>
          )}
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
            <Checkbox name="nightShift" defaultChecked={cell?.nightShift ?? false} />
            {t.adminAttendance.nightShift}
          </label>
          <fieldset className="flex flex-col gap-2.5 rounded-lg bg-surface-muted p-3.5">
            <legend className="sr-only">{t.adminAttendance.countAs}</legend>
            <input type="hidden" name="waive" value={waive.join(",")} />
            <span className="text-sm font-bold">{t.adminAttendance.countAs}</span>
            <span className="-mt-1.5 text-xs text-text-muted">{t.adminAttendance.countAsHint}</span>
            {(
              [
                ["half_day", t.adminAttendance.waiveHalf],
                ["late", t.adminAttendance.waiveLate],
                ["early_leave", t.adminAttendance.waiveEarly],
              ] as const
            ).map(([flag, label]) => (
              <label key={flag} className="flex cursor-pointer items-center gap-3 text-sm">
                <Checkbox checked={waive.includes(flag)} onCheckedChange={(c) => toggleWaive(flag, c === true)} />
                {label}
              </label>
            ))}
          </fieldset>
          <FormField label={t.adminAttendance.remark} hint={t.adminAttendance.remarkHint}>
            <Textarea name="reason" rows={2} defaultValue={cell?.remark ?? ""} placeholder={t.adminAttendance.reasonPlaceholder} />
          </FormField>
          <Button type="submit" loading={busy} disabled={!userId || !formDirty}>
            {t.adminAttendance.save}
          </Button>
        </form>
      )}
    </Dialog>
  );
}
