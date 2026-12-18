import type { ReactNode } from "react";
import type { DocumentView } from "@aakruti/core/documents";
import type { Locale, Messages } from "@aakruti/i18n";
import { StatusPill } from "@aakruti/ui";
import { ExternalLinkSafe } from "./external-link-safe";
import { documentLabel } from "./document-type-field";

type Props = { t: Messages; locale: Locale; rows: DocumentView[]; actions?: (doc: DocumentView) => ReactNode };

const size = (bytes: number) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const tone = { PENDING: "warning", APPROVED: "success", REJECTED: "danger" } as const;

/** Document list rows: title, type, size, date and review status; opens in a new tab. */
export function DocumentRows({ t, locale, rows, actions }: Props) {
  const date = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
  const label = { PENDING: t.documents.pending, APPROVED: t.documents.approved, REJECTED: t.documents.rejected };
  return (
    <ul className="divide-y divide-border">
      {rows.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
          <ExternalLinkSafe href={`/api/v1/documents/${d.id}`} className="flex min-w-0 flex-1 flex-col text-text no-underline hover:underline">
            <span className="truncate font-semibold">{documentLabel(t, d.title)}</span>
            <span className="text-xs text-text-muted">
              {t.documents[d.category]} · {size(d.sizeBytes)} · {date.format(new Date(d.createdAt))}
            </span>
            {d.status === "REJECTED" && d.reviewNote && <span className="text-xs text-status-danger">“{d.reviewNote}”</span>}
          </ExternalLinkSafe>
          <StatusPill tone={tone[d.status]} size="sm">
            {label[d.status]}
          </StatusPill>
          {actions?.(d)}
        </li>
      ))}
    </ul>
  );
}
