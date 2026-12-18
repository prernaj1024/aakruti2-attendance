"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { BoardResponse, BoardStatus } from "@aakruti/core/attendance";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Avatar,
  Button,
  Checkbox,
  DataTable,
  Dialog,
  EmptyState,
  FilterChips,
  Input,
  Label,
  MapPin,
  Moon,
  Pagination,
  RadioGroup,
  RadioItem,
  Search,
  StatusPill,
  type DataTableColumn,
  type StatusTone,
} from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { formatDuration, formatTime } from "./format";

type Props = { t: Messages; locale: Locale };
type Filter = "all" | "present" | "late" | "absent" | "checked_out" | "night";
type Row = BoardResponse["rows"][number];

const STATUS_TONE: Record<BoardStatus, StatusTone> = {
  present: "success",
  late: "warning",
  absent: "danger",
  checked_out: "info",
  night: "night",
  off: "neutral",
};

/** Admin Today board: live counts, filters, search and a paged staff table (filtered on the server). */
export function TodayBoard({ t, locale }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [data, setData] = useState<BoardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [nightOpen, setNightOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ filter, page: String(page), q });
      setData(await api<BoardResponse>(`/attendance/board?${params}`));
      setUpdatedAt(new Date());
      setError(null);
    } catch (err) {
      setError(errorMessage(t, err));
    }
  }, [filter, page, q, t]);

  // Load on change (search debounced) and refresh every 30 s.
  useEffect(() => {
    const id = setTimeout(() => void load(), q ? 300 : 0);
    const poll = setInterval(() => void load(), 30_000);
    return () => {
      clearTimeout(id);
      clearInterval(poll);
    };
  }, [load, q]);

  const statusLabel: Record<BoardStatus, string> = {
    present: t.board.present,
    late: t.board.late,
    absent: t.board.absent,
    checked_out: t.board.checkedOut,
    night: t.board.night,
    off: t.board.off,
  };
  const flagLabel: Record<string, string> = {
    late: t.attendance.flagLate,
    early_leave: t.attendance.flagEarly,
    half_day: t.attendance.flagHalf,
    sunday: t.attendance.flagSunday,
    auto_checkout: t.attendance.flagAuto,
    weak_gps: t.attendance.flagWeak,
  };

  const columns: DataTableColumn<Row>[] = [
    {
      id: "staff",
      header: t.board.colStaff,
      cell: (r) => (
        <span className="flex items-center gap-3">
          <Avatar name={r.name} size="sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{r.name}</span>
            {r.designation && <span className="text-xs text-text-muted">{r.designation}</span>}
            {r.workNote && (
              <span className="line-clamp-2 max-w-72 text-xs text-text-subtle" title={r.workNote}>
                {t.calendar.workNote}: {r.workNote}
              </span>
            )}
          </span>
        </span>
      ),
    },
    { id: "status", header: t.board.colStatus, cell: (r) => <StatusPill tone={STATUS_TONE[r.status]} size="sm">{statusLabel[r.status]}</StatusPill> },
    { id: "in", header: t.board.colIn, cell: (r) => <span className="tabular-nums">{r.checkInAt ? formatTime(r.checkInAt, locale) : "—"}</span> },
    { id: "out", header: t.board.colOut, cell: (r) => <span className="text-text-muted tabular-nums">{r.checkOutAt ? formatTime(r.checkOutAt, locale) : "—"}</span> },
    { id: "worked", header: t.board.colWorked, cell: (r) => <span className="tabular-nums">{r.checkInAt ? formatDuration(r.workedMinutes, locale) : "—"}</span> },
    {
      id: "flags",
      header: t.board.colFlags,
      cell: (r) => (
        <span className="flex flex-wrap gap-1.5">
          {r.nightShift && <StatusPill tone="night" size="sm" dot={false}>{t.attendance.flagNight}</StatusPill>}
          {r.flags
            .filter((f) => f !== "late" && flagLabel[f])
            .map((f) => (
              <StatusPill key={f} tone={f === "sunday" ? "info" : "warning"} size="sm" dot={false}>
                {flagLabel[f]}
              </StatusPill>
            ))}
        </span>
      ),
    },
  ];

  const counts = data?.counts;
  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const from = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  return (
    <div className="flex flex-col gap-5">
      {data && !data.locationSet && (
        <Alert
          tone="warning"
          action={
            <Button asChild size="sm" variant="secondary">
              <Link href={`/${locale}/admin/settings?tab=workshop`}>{t.board.setLocation}</Link>
            </Button>
          }
        >
          {t.board.noLocation}
        </Alert>
      )}
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips<Filter>
          label={t.board.filterLabel}
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          chips={[
            { value: "all", label: t.board.all, count: counts?.all },
            { value: "present", label: t.board.present, count: counts?.present, tone: "success" },
            { value: "late", label: t.board.late, count: counts?.late, tone: "warning" },
            { value: "absent", label: t.board.absent, count: counts?.absent, tone: "danger" },
            { value: "checked_out", label: t.board.checkedOut, count: counts?.checked_out, tone: "info" },
            { value: "night", label: t.board.night, count: counts?.night, tone: "night" },
          ]}
        />
      </div>

      <DataTable
        caption={t.board.title}
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={(r) => r.userId}
        minWidth={760}
        toolbar={
          <>
            <div className="w-full sm:w-72">
              <Input
                aria-label={t.common.search}
                placeholder={t.board.searchPlaceholder}
                leadingIcon={<Search className="size-4" aria-hidden />}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Button variant="secondary" leadingIcon={<Moon className="size-4" aria-hidden />} onClick={() => setNightOpen(true)}>
              {t.board.markNight}
            </Button>
          </>
        }
        empty={<EmptyState icon={<MapPin className="size-6" aria-hidden />} title={t.board.empty} />}
        footer={
          <>
            <span className="tabular-nums">
              {data && data.total > 0 ? format(t.common.showing, { from, to, total: data.total }) : ""}
              {updatedAt && <span className="ml-3 text-xs">· {format(t.board.refreshed, { time: formatTime(updatedAt, locale) })}</span>}
            </span>
            <Pagination
              page={data?.page ?? 1}
              pageCount={pageCount}
              onPageChange={setPage}
              labels={{ previous: t.common.previous, next: t.common.next, nav: t.common.pages, page: (n) => format(t.common.page, { n }) }}
            />
          </>
        }
      />

      <MarkNightDialog
        t={t}
        open={nightOpen}
        onOpenChange={setNightOpen}
        onDone={() => {
          setNotice(t.board.marked);
          void load();
        }}
      />
    </div>
  );
}

function MarkNightDialog({
  t,
  open,
  onOpenChange,
  onDone,
}: {
  t: Messages;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const [who, setWho] = useState<"everyone" | "selected">("everyone");
  const [staff, setStaff] = useState<Row[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    void api<BoardResponse>("/attendance/board?filter=all&pageSize=200")
      .then((d) => setStaff(d.rows))
      .catch(() => setStaff([]));
  }, [open]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api("/attendance/night-shift/mark", { body: { userIds: who === "everyone" ? null : [...selected] } });
      onOpenChange(false);
      setSelected(new Set());
      onDone();
    } catch (err) {
      setError(errorMessage(t, err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t.board.markNightTitle}
      description={t.board.markNightBody}
      closeLabel={t.common.close}
      variant="sheet"
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            {t.common.cancel}
          </Button>
          <Button onClick={save} loading={busy} disabled={who === "selected" && selected.size === 0}>
            {t.board.save}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <RadioGroup value={who} onValueChange={(v) => setWho(v as "everyone" | "selected")} aria-label={t.board.markNightTitle}>
          <div className="flex items-center gap-3">
            <RadioItem id="night-everyone" value="everyone" />
            <Label htmlFor="night-everyone">{t.board.everyone}</Label>
          </div>
          <div className="flex items-center gap-3">
            <RadioItem id="night-selected" value="selected" />
            <Label htmlFor="night-selected">{t.board.colStaff}</Label>
          </div>
        </RadioGroup>
        {who === "selected" && (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-lg border border-border p-2">
            {staff.map((s) => (
              <li key={s.userId} className="flex items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-muted">
                <Checkbox
                  id={`night-${s.userId}`}
                  checked={selected.has(s.userId)}
                  onCheckedChange={(v) =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (v === true) next.add(s.userId);
                      else next.delete(s.userId);
                      return next;
                    })
                  }
                />
                <Label htmlFor={`night-${s.userId}`} className="flex-1 cursor-pointer font-medium">
                  {s.name}
                </Label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
