"use client";

import { useState } from "react";
import type { DocumentPeopleResponse, DocumentPerson } from "@aakruti/core/documents";
import type { Locale, Messages } from "@aakruti/i18n";
import { Alert, ArrowLeft, Avatar, Badge, Card, EmptyState, FileText, FilterChips, Input, Search, Skeleton, cn } from "@aakruti/ui";
import { StaffDocuments } from "@/features/staff/components/staff-documents";
import { useApiData } from "@/lib/use-api";
import { documentLabel } from "./document-type-field";

type Props = { t: Messages; locale: Locale };
type Filter = "review" | "with" | "all";

const dot = { PENDING: "bg-day-late", APPROVED: "bg-day-present", REJECTED: "bg-day-absent" } as const;

/**
 * Admin Documents: everyone's documents by person — only names and titles are
 * listed. Choosing a person opens their files to view, approve, reject or upload.
 */
export function DocumentsOverview({ t, locale }: Props) {
  const [filter, setFilter] = useState<Filter>("with");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<DocumentPerson | null>(null);
  const [version, setVersion] = useState(0);
  const { data, error } = useApiData<DocumentPeopleResponse>(t, `/documents?${new URLSearchParams({ filter, q, v: String(version) })}`, q ? 300 : 0);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className={cn("flex flex-col gap-4", selected && "hidden lg:flex")}>
        <FilterChips<Filter>
          label={t.documents.filterLabel}
          value={filter}
          onChange={setFilter}
          chips={[
            { value: "review", label: t.documents.needsReview, count: data?.counts.pending, tone: "warning" },
            { value: "with", label: t.documents.withDocs, count: data?.counts.withDocuments, tone: "success" },
            { value: "all", label: t.documents.allStaff, count: data?.counts.all },
          ]}
        />
        <Input
          aria-label={t.common.search}
          placeholder={t.documents.searchPlaceholder}
          leadingIcon={<Search className="size-4" aria-hidden />}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <Card className="overflow-hidden rounded-2xl">
          {!data ? (
            <Skeleton className="m-4 h-40" />
          ) : data.people.length === 0 ? (
            <EmptyState icon={<FileText className="size-6" aria-hidden />} title={filter === "review" ? t.documents.nothingToReview : t.documents.empty} />
          ) : (
            <ul className="divide-y divide-border">
              {data.people.map((p) => (
                <li key={p.userId}>
                  <button
                    type="button"
                    onClick={() => setSelected(p)}
                    aria-current={selected?.userId === p.userId || undefined}
                    className={cn(
                      "flex w-full cursor-pointer items-start gap-3 px-4 py-3.5 text-left hover:bg-surface-muted",
                      selected?.userId === p.userId && "bg-primary-soft hover:bg-primary-soft",
                    )}
                  >
                    <Avatar name={p.name} size="md" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold">{p.name}</span>
                        {p.pending > 0 && <Badge>{p.pending}</Badge>}
                      </span>
                      {p.documents.length === 0 ? (
                        <span className="text-xs text-text-muted">{t.documents.none}</span>
                      ) : (
                        <span className="flex flex-wrap gap-1.5">
                          {p.documents.map((d) => (
                            <span key={d.id} className="inline-flex items-center gap-1.5 rounded-full bg-surface-muted px-2 py-0.5 text-xs">
                              <span aria-hidden className={cn("size-2 rounded-full", dot[d.status])} />
                              {documentLabel(t, d.title)}
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className={cn("flex flex-col gap-3", !selected && "hidden lg:flex")}>
        {selected ? (
          <>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-semibold lg:hidden"
            >
              <ArrowLeft className="size-4" aria-hidden />
              {t.documents.allPeople}
            </button>
            <div className="flex items-center gap-3">
              <Avatar name={selected.name} size="lg" />
              <div className="flex flex-col">
                <h2 className="text-xl font-extrabold">{selected.name}</h2>
                <span className="text-sm text-text-muted">{selected.designation ?? ""}</span>
              </div>
            </div>
            <StaffDocuments key={selected.userId} t={t} locale={locale} staffId={selected.userId} onChange={() => setVersion((v) => v + 1)} />
          </>
        ) : (
          <Card className="rounded-2xl">
            <EmptyState icon={<FileText className="size-6" aria-hidden />} title={t.documents.pickPerson} description={t.documents.pickPersonHint} />
          </Card>
        )}
      </div>
    </div>
  );
}
