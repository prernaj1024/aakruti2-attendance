"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { StaffListItem, StaffListResponse } from "@aakruti/core/staff";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Avatar,
  ChevronRight,
  DataTable,
  EmptyState,
  FilterChips,
  Input,
  Pagination,
  Search,
  StatusPill,
  Users,
  type DataTableColumn,
} from "@aakruti/ui";
import { api } from "@/lib/api-client";
import { formatTime } from "@/features/attendance/components/format";
import { errorMessage } from "@/lib/errors";

type Props = { t: Messages; locale: Locale };
type Filter = "all" | "active" | "inactive" | "pending_phone";

const dateFormat = (locale: Locale) =>
  new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeZone: "UTC" });

/** Staff list: filter chips, search and pages — all done on the server, so it scales. */
export function StaffList({ t, locale }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StaffListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ status: filter, q, page: String(page) });
      setData(await api<StaffListResponse>(`/staff?${params}`));
      setError(null);
    } catch (err) {
      setError(errorMessage(t, err));
    }
  }, [filter, q, page, t]);

  useEffect(() => {
    const id = setTimeout(() => void load(), q ? 300 : 0);
    return () => clearTimeout(id);
  }, [load, q]);

  const base = `/${locale}/admin/staff`;
  const columns: DataTableColumn<StaffListItem>[] = [
    {
      id: "name",
      header: t.staff.colName,
      cell: (s) => (
        <Link href={`${base}/${s.id}`} className="flex items-center gap-3 text-text no-underline">
          <Avatar name={s.name} size="sm" />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{s.name}</span>
            <span className="text-xs text-text-muted">{s.designation ?? "—"}</span>
          </span>
        </Link>
      ),
    },
    { id: "phone", header: t.staff.colPhone, cell: (s) => <span className="font-en tabular-nums">{s.phone ?? "—"}</span> },
    {
      id: "today",
      header: t.staff.colToday,
      cell: (s) =>
        s.status !== "ACTIVE" ? (
          <span className="text-text-muted">—</span>
        ) : s.today.state === "in" ? (
          <StatusPill tone="success" size="sm">
            {format(t.staff.todayIn, { time: formatTime(s.today.at!, locale) })}
          </StatusPill>
        ) : s.today.state === "out" ? (
          <StatusPill tone="neutral" size="sm">
            {format(t.staff.todayOut, { time: formatTime(s.today.at!, locale) })}
          </StatusPill>
        ) : s.today.state === "leave" ? (
          <StatusPill tone="info" size="sm">
            {t.staff.todayLeave}
          </StatusPill>
        ) : (
          <span className="text-sm text-text-muted">{t.staff.todayNotIn}</span>
        ),
    },
    {
      id: "status",
      header: t.staff.colStatus,
      cell: (s) => (
        <StatusPill tone={s.status === "ACTIVE" ? "success" : "neutral"} size="sm">
          {s.status === "ACTIVE" ? t.staff.active : t.staff.inactive}
        </StatusPill>
      ),
    },
    {
      id: "phoneState",
      header: t.staff.colRegistered,
      cell: (s) =>
        s.phoneState === "pending" ? (
          <StatusPill tone="warning" size="sm" dot={false}>{t.staff.pending}</StatusPill>
        ) : s.phoneState === "registered" ? (
          <span className="text-sm text-status-success">{t.staff.registered}</span>
        ) : (
          <span className="text-sm text-text-muted">{t.staff.none}</span>
        ),
    },
    {
      id: "joined",
      header: t.staff.colJoined,
      cell: (s) => <span className="text-text-muted tabular-nums">{s.joinedOn ? dateFormat(locale).format(new Date(s.joinedOn)) : "—"}</span>,
    },
    {
      id: "open",
      header: <span className="sr-only">{t.staff.view}</span>,
      align: "right",
      cell: (s) => (
        <Link
          href={`${base}/${s.id}`}
          aria-label={`${t.staff.view} ${s.name}`}
          className="inline-flex size-9 items-center justify-center rounded-full text-text-muted hover:bg-surface-muted hover:text-text"
        >
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      ),
    },
  ];

  const pageCount = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const from = data && data.total > 0 ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  return (
    <div className="flex flex-col gap-5">
      {error && <Alert tone="danger">{error}</Alert>}
      <FilterChips<Filter>
        label={t.staff.filterLabel}
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setPage(1);
        }}
        chips={[
          { value: "all", label: t.staff.all, count: data?.counts.all },
          { value: "active", label: t.staff.active, count: data?.counts.active, tone: "success" },
          { value: "pending_phone", label: t.staff.pendingPhone, count: data?.counts.pendingPhones, tone: "warning" },
          { value: "inactive", label: t.staff.inactive, count: data?.counts.inactive, tone: "neutral" },
        ]}
      />
      <DataTable
        caption={t.staff.title}
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={(s) => s.id}
        minWidth={720}
        toolbar={
          <div className="w-full sm:w-80">
            <Input
              aria-label={t.common.search}
              placeholder={t.staff.searchPlaceholder}
              leadingIcon={<Search className="size-4" aria-hidden />}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
        }
        empty={<EmptyState icon={<Users className="size-6" aria-hidden />} title={t.staff.empty} />}
        footer={
          <>
            <span className="tabular-nums">{data && data.total > 0 ? format(t.common.showing, { from, to, total: data.total }) : ""}</span>
            <Pagination
              page={data?.page ?? 1}
              pageCount={pageCount}
              onPageChange={setPage}
              labels={{ previous: t.common.previous, next: t.common.next, nav: t.common.pages, page: (n) => format(t.common.page, { n }) }}
            />
          </>
        }
      />
      <p className="text-xs text-text-muted">{t.staff.statusHelp}</p>
    </div>
  );
}
