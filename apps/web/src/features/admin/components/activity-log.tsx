"use client";

import { useState } from "react";
import type { AuditEntry, AuditListResponse } from "@aakruti/core/settings";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { Alert, ChevronDown, ChevronUp, DataTable, EmptyState, History, Input, Pagination, Search, Select, type DataTableColumn } from "@aakruti/ui";
import { useApiData } from "@/lib/use-api";

type Props = { t: Messages; locale: Locale };

/** Activity log: who changed what, when — filter by area or person, expand to see old → new. */
export function ActivityLog({ t, locale }: Props) {
  const [area, setArea] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const { data, error } = useApiData<AuditListResponse>(t, `/audit?${new URLSearchParams({ action: area, q, page: String(page) })}`, q ? 300 : 0);
  const when = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

  const columns: DataTableColumn<AuditEntry>[] = [
    { id: "when", header: t.activity.colWhen, cell: (r) => <span className="whitespace-nowrap text-text-muted tabular-nums">{when.format(new Date(r.createdAt))}</span> },
    { id: "who", header: t.activity.colWho, cell: (r) => <span className="font-semibold">{r.actor?.name ?? t.activity.system}</span> },
    { id: "what", header: t.activity.colWhat, cell: (r) => <code className="rounded bg-surface-muted px-1.5 py-0.5 font-en text-xs">{r.action}</code> },
    { id: "about", header: t.activity.colAbout, cell: (r) => r.subject ?? <span className="text-text-muted">—</span> },
    {
      id: "more",
      header: <span className="sr-only">{t.activity.details}</span>,
      align: "right",
      cell: (r) =>
        r.before || r.after ? (
          <button
            type="button"
            aria-expanded={open === r.id}
            onClick={() => setOpen(open === r.id ? null : r.id)}
            className="inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-text-muted hover:text-text"
          >
            {t.activity.details}
            {open === r.id ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
          </button>
        ) : null,
    },
  ];

  const opened = data?.rows.find((r) => r.id === open);

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <DataTable
        caption={t.activity.title}
        columns={columns}
        rows={data?.rows ?? []}
        rowKey={(r) => r.id}
        minWidth={760}
        toolbar={
          <div className="flex w-full flex-wrap gap-3">
            <div className="w-full sm:w-72">
              <Input
                aria-label={t.common.search}
                placeholder={t.activity.searchPlaceholder}
                leadingIcon={<Search className="size-4" aria-hidden />}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="w-full sm:w-52">
              <Select
                aria-label={t.activity.area}
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  setPage(1);
                }}
                options={[{ value: "", label: `${t.activity.area}: ${t.common.all}` }, ...(data?.actions ?? []).map((a) => ({ value: a, label: a }))]}
              />
            </div>
          </div>
        }
        empty={<EmptyState icon={<History className="size-6" aria-hidden />} title={t.activity.empty} />}
        footer={
          data && data.total > data.pageSize ? (
            <>
              <span className="tabular-nums">
                {format(t.common.showing, { from: (data.page - 1) * data.pageSize + 1, to: Math.min(data.page * data.pageSize, data.total), total: data.total })}
              </span>
              <Pagination
                page={data.page}
                pageCount={Math.ceil(data.total / data.pageSize)}
                onPageChange={setPage}
                labels={{ previous: t.common.previous, next: t.common.next, nav: t.common.pages, page: (n) => format(t.common.page, { n }) }}
              />
            </>
          ) : undefined
        }
      />
      {opened && (
        <div className="grid gap-3 sm:grid-cols-2">
          {(["before", "after"] as const).map((k) => (
            <div key={k} className="flex flex-col gap-1.5">
              <span className="text-xs font-bold tracking-wide text-text-muted uppercase">{t.activity[k]}</span>
              <pre className="max-h-72 overflow-auto rounded-lg border border-border bg-surface p-3 font-en text-xs whitespace-pre-wrap">
                {opened[k] ? JSON.stringify(opened[k], null, 2) : "—"}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
