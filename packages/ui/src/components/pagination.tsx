"use client";

import { cn } from "../lib/cn";

export type PaginationLabels = {
  previous: string;
  next: string;
  /** e.g. (n) => `Page ${n}` */
  page: (n: number) => string;
  /** Accessible name for the nav, e.g. "Pages". */
  nav: string;
};

export type PaginationProps = {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  labels: PaginationLabels;
  className?: string;
};

/** Page numbers to show: first, last, current ±1, with gaps ("…"). */
export function pageWindow(page: number, pageCount: number): (number | "gap")[] {
  const out: (number | "gap")[] = [];
  for (let p = 1; p <= pageCount; p++) {
    if (p === 1 || p === pageCount || Math.abs(p - page) <= 1) out.push(p);
    else if (out[out.length - 1] !== "gap") out.push("gap");
  }
  return out;
}

const btn =
  "inline-flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-md border px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";

export function Pagination({ page, pageCount, onPageChange, labels, className }: PaginationProps) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label={labels.nav} className={cn("flex items-center gap-1.5", className)}>
      <button
        type="button"
        className={cn(btn, "border-border-strong bg-surface hover:bg-surface-muted")}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        {labels.previous}
      </button>
      {pageWindow(page, pageCount).map((p, i) =>
        p === "gap" ? (
          <span key={`gap-${i}`} aria-hidden className="px-1 text-text-muted">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-label={labels.page(p)}
            aria-current={p === page ? "page" : undefined}
            onClick={() => onPageChange(p)}
            className={cn(
              btn,
              "tabular-nums",
              p === page
                ? "border-inverse bg-inverse text-text-inverse"
                : "border-border-strong bg-surface hover:bg-surface-muted",
            )}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        className={cn(btn, "border-border-strong bg-surface hover:bg-surface-muted")}
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      >
        {labels.next}
      </button>
    </nav>
  );
}
