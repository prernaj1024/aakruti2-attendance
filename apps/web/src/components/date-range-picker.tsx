"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { Locale } from "@aakruti/i18n";
import { ChevronLeft, ChevronRight, cn } from "@aakruti/ui";
import { formatMonth } from "@/features/attendance/components/format";

export type DateRange = { start: string; end: string };

type Props = {
  value: DateRange;
  onChange: (range: DateRange) => void;
  locale: Locale;
  /** "Sun,Mon,…" — translated, Sunday first. */
  weekdays: string;
  labels: { previous: string; next: string };
  /** Earliest date that can be picked. */
  min?: string;
  /** Days that don't count as leave (Sundays, holidays) — shown muted. */
  isOff?: (date: string) => boolean;
};

const shift = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const daysOf = (month: string) => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
};
const order = (a: string, b: string): DateRange => (a <= b ? { start: a, end: b } : { start: b, end: a });

/**
 * Month calendar for picking a date range. Press on a day and drag forwards or
 * backwards to select; or tap the first day, then the last. Works with mouse and touch.
 */
export function DateRangePicker({ value, onChange, locale, weekdays, labels, min, isOff }: Props) {
  const [month, setMonth] = useState(value.start.slice(0, 7));
  const anchor = useRef<string | null>(null);
  const moved = useRef(false);
  const [tapStart, setTapStart] = useState<string | null>(null);
  const dates = daysOf(month);
  const lead = new Date(`${dates[0]}T00:00:00Z`).getUTCDay();

  const dateAt = (e: PointerEvent) =>
    (document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-date]") as HTMLElement | null)?.dataset.date ?? null;
  const allowed = (d: string | null): d is string => Boolean(d) && (!min || d! >= min);

  function down(e: PointerEvent<HTMLDivElement>) {
    const d = dateAt(e);
    if (!allowed(d)) return;
    // Keep receiving moves while the finger/mouse drags across days.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Not every pointer can be captured; dragging still works without it.
    }
    anchor.current = d;
    moved.current = false;
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!anchor.current) return;
    const d = dateAt(e);
    if (!allowed(d) || (d === anchor.current && !moved.current)) return;
    moved.current = true;
    setTapStart(null);
    onChange(order(anchor.current, d));
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const start = anchor.current;
    anchor.current = null;
    if (!start || moved.current) return;
    const d = dateAt(e) ?? start;
    // A tap: first tap starts a range, second tap ends it.
    if (tapStart && tapStart !== d) {
      onChange(order(tapStart, d));
      setTapStart(null);
    } else {
      onChange({ start: d, end: d });
      setTapStart(d);
    }
  }

  const btn =
    "inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-text hover:bg-surface-muted disabled:opacity-30";

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border p-3 select-none">
      <div className="flex items-center justify-between">
        <button type="button" className={btn} aria-label={labels.previous} onClick={() => setMonth(shift(month, -1))} disabled={Boolean(min && shift(month, -1) < min.slice(0, 7))}>
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <span className="font-bold">{formatMonth(month, locale)}</span>
        <button type="button" className={btn} aria-label={labels.next} onClick={() => setMonth(shift(month, 1))}>
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-text-muted">
        {weekdays.split(",").map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid touch-none grid-cols-7 gap-y-1" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => (anchor.current = null)}>
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {dates.map((d) => {
          const inRange = d >= value.start && d <= value.end;
          const edge = d === value.start || d === value.end;
          const off = isOff?.(d) ?? false;
          const disabled = Boolean(min && d < min);
          return (
            <span
              key={d}
              data-date={disabled ? undefined : d}
              role="button"
              tabIndex={disabled ? -1 : 0}
              aria-pressed={inRange}
              aria-disabled={disabled}
              onKeyDown={(e) => {
                if (disabled || (e.key !== "Enter" && e.key !== " ")) return;
                e.preventDefault();
                if (tapStart && tapStart !== d) {
                  onChange(order(tapStart, d));
                  setTapStart(null);
                } else {
                  onChange({ start: d, end: d });
                  setTapStart(d);
                }
              }}
              className={cn(
                "flex h-10 cursor-pointer items-center justify-center text-sm font-semibold tabular-nums",
                inRange && "bg-primary-soft",
                d === value.start && "rounded-l-full",
                d === value.end && "rounded-r-full",
                disabled && "cursor-not-allowed text-text-muted opacity-30",
                off && !edge && "text-text-muted line-through decoration-1",
              )}
            >
              <span className={cn("flex size-9 items-center justify-center rounded-full", edge && "bg-primary text-primary-text")}>
                {Number(d.slice(8))}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
