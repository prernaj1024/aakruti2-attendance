"use client";

import type { Locale } from "@aakruti/i18n";
import { ChevronLeft, ChevronRight, cn } from "@aakruti/ui";
import { formatMonth } from "@/features/attendance/components/format";

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

type Props = {
  value: string;
  onChange: (month: string) => void;
  locale: Locale;
  labels: { previous: string; next: string };
  /** Latest month that can be picked (e.g. the current month). */
  max?: string;
  /** Show a year instead of a month (value "2026"). */
  mode?: "month" | "year";
  className?: string;
};

const btn =
  "inline-flex size-11 cursor-pointer items-center justify-center rounded-full border border-border-strong bg-surface text-text hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40";

/** ‹ October 2026 › */
export function MonthSwitcher({ value, onChange, locale, labels, max, mode = "month", className }: Props) {
  const next = mode === "year" ? String(Number(value) + 1) : shiftMonth(value, 1);
  const prev = mode === "year" ? String(Number(value) - 1) : shiftMonth(value, -1);
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <button type="button" className={btn} aria-label={labels.previous} onClick={() => onChange(prev)}>
        <ChevronLeft className="size-5" aria-hidden />
      </button>
      <span className="min-w-36 text-center text-md font-bold tabular-nums" aria-live="polite">
        {mode === "year" ? value : formatMonth(value, locale)}
      </span>
      <button type="button" className={btn} aria-label={labels.next} disabled={Boolean(max && next > max)} onClick={() => onChange(next)}>
        <ChevronRight className="size-5" aria-hidden />
      </button>
    </div>
  );
}
