"use client";

import { useState } from "react";
import type { LeaveListResponse, LeaveRequestView } from "@aakruti/core/leave";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import {
  Alert,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FilterChips,
  Pagination,
  StatusPill,
  Sunrise,
  type DataTableColumn,
} from "@aakruti/ui";
import { DecisionDialog } from "@/components/decision-dialog";
import { formatDateRange, formatDays } from "@/features/attendance/components/format";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/errors";
import { useApiData } from "@/lib/use-api";
import { daysText, leaveTypeName } from "./my-leave";

type Status = "PENDING" | "APPROVED" | "REJECTED";
type Props = { t: Messages; locale: Locale };

/** Admin leave requests: approve / reject (with note), cancel approved leave. */
export function AdminLeave({ t, locale }: Props) {
  const [status, setStatus] = useState<Status>("PENDING");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const { data, error } = useApiData<LeaveListResponse>(t, `/leave?status=${status}&page=${page}&v=${version}`);
  const [deciding, setDeciding] = useState<{ r: LeaveRequestView; approve: boolean } | null>(null);
  const [revoking, setRevoking] = useState<LeaveRequestView | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const unpaidIfApproved = (r: LeaveRequestView) =>
    r.available === undefined || r.available === null ? 0 : Math.max(0, r.days - Math.max(0, r.available));

  const columns: DataTableColumn<LeaveRequestView>[] = [
    { id: "who", header: t.adminLeave.colStaff, cell: (r) => <span className="font-semibold">{r.user.name}</span> },
    { id: "type", header: t.adminLeave.colType, cell: (r) => leaveTypeName(r.type, locale) },
    {
      id: "dates",
      header: t.adminLeave.colDates,
      cell: (r) => (
        <span className="flex flex-col tabular-nums">
          <span>{formatDateRange(r.startDate, r.endDate, locale)}</span>
          {r.halfDay && <span className="text-xs text-text-muted">{r.halfDay === "FIRST" ? t.leave.firstHalfShort : t.leave.secondHalfShort}</span>}
        </span>
      ),
    },
    { id: "days", header: t.adminLeave.colDays, cell: (r) => <span className="tabular-nums">{daysText(t, r.days)}</span> },
    { id: "reason", header: t.adminLeave.colReason, cell: (r) => <span className="line-clamp-2 max-w-56 text-sm text-text-muted">{r.reason ?? "—"}</span> },
    status === "PENDING"
      ? {
          id: "balance",
          header: t.adminLeave.colBalance,
          cell: (r) =>
            r.available === null || r.available === undefined ? (
              <span className="text-text-muted">—</span>
            ) : (
              <span className="flex flex-col">
                <span className="tabular-nums">{formatDays(r.available)}</span>
                {unpaidIfApproved(r) > 0 && (
                  <span className="text-xs font-semibold text-status-danger">{format(t.adminLeave.willBeUnpaid, { n: formatDays(unpaidIfApproved(r)) })}</span>
                )}
              </span>
            ),
        }
      : {
          id: "result",
          header: t.adminLeave.colResult,
          cell: (r) =>
            r.status === "APPROVED" ? (
              <span className="tabular-nums">
                {formatDays(r.paidDays)} / <span className={r.unpaidDays > 0 ? "font-semibold text-status-danger" : ""}>{formatDays(r.unpaidDays)}</span>
              </span>
            ) : (
              <span className="text-sm text-text-muted italic">{r.decisionNote ?? ""}</span>
            ),
        },
    {
      id: "actions",
      header: <span className="sr-only">{t.common.status}</span>,
      align: "right",
      cell: (r) =>
        r.status === "PENDING" ? (
          <span className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setDeciding({ r, approve: false })}>
              {t.common.reject}
            </Button>
            <Button size="sm" variant="success" onClick={() => setDeciding({ r, approve: true })}>
              {t.common.approve}
            </Button>
          </span>
        ) : r.status === "APPROVED" ? (
          <Button size="sm" variant="ghost" onClick={() => setRevoking(r)}>
            {t.adminLeave.revoke}
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="danger">{error}</Alert>}
      {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
      <FilterChips<Status>
        label={t.adminLeave.filterLabel}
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
        caption={t.adminLeave.title}
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={(r) => r.id}
        minWidth={860}
        empty={<EmptyState icon={<Sunrise className="size-6" aria-hidden />} title={t.adminLeave.empty} />}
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
        title={deciding ? format(deciding.approve ? t.adminLeave.approveTitle : t.adminLeave.rejectTitle, { name: deciding.r.user.name }) : ""}
        description={
          deciding
            ? `${leaveTypeName(deciding.r.type, locale)} · ${formatDateRange(deciding.r.startDate, deciding.r.endDate, locale)} · ${daysText(t, deciding.r.days)}`
            : undefined
        }
        onDecide={async (note) => {
          if (!deciding) return;
          await api(`/leave/${deciding.r.id}/decision`, { body: { approve: deciding.approve, note } });
          setNotice({ tone: "success", text: t.adminLeave.decided });
          setVersion((v) => v + 1);
        }}
      >
        {deciding?.approve && unpaidIfApproved(deciding.r) > 0 && (
          <Alert tone="warning">{format(t.adminLeave.willBeUnpaid, { n: formatDays(unpaidIfApproved(deciding.r)) })}</Alert>
        )}
        {deciding?.r.reason && (
          <p className="rounded-md bg-surface-muted px-3 py-2.5 text-sm">
            <StatusPill tone="neutral" size="sm" dot={false} className="mr-2">
              {t.common.reason}
            </StatusPill>
            {deciding.r.reason}
          </p>
        )}
      </DecisionDialog>
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={revoking ? format(t.adminLeave.revokeTitle, { name: revoking.user.name }) : ""}
        description={t.adminLeave.revokeBody}
        confirmLabel={t.adminLeave.revoke}
        cancelLabel={t.common.cancel}
        closeLabel={t.common.close}
        tone="danger"
        loading={busy}
        onConfirm={async () => {
          if (!revoking) return;
          setBusy(true);
          try {
            await api(`/leave/${revoking.id}/revoke`, { method: "POST" });
            setRevoking(null);
            setNotice({ tone: "success", text: t.adminLeave.decided });
            setVersion((v) => v + 1);
          } catch (err) {
            setRevoking(null);
            setNotice({ tone: "danger", text: errorMessage(t, err) });
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
