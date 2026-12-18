"use client";

import { cn } from "../lib/cn";
import type { StatusTone } from "../lib/types";

const dot: Record<StatusTone, string> = {
  success: "bg-status-success-solid",
  warning: "bg-status-warning-solid",
  danger: "bg-status-danger-solid",
  info: "bg-status-info-solid",
  night: "bg-status-night-solid",
  neutral: "bg-status-neutral-solid",
};

export type FilterChip<T extends string> = {
  value: T;
  label: string;
  count?: number;
  tone?: StatusTone;
};

export type FilterChipsProps<T extends string> = {
  chips: FilterChip<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name for the group, e.g. "Filter staff by status". */
  label: string;
  className?: string;
};

/** Single-select filter buttons with counts (Today board, lists). */
export function FilterChips<T extends string>({ chips, value, onChange, label, className }: FilterChipsProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-2.5", className)}>
      {chips.map((chip) => {
        const active = chip.value === value;
        return (
          <button
            key={chip.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(chip.value)}
            className={cn(
              "inline-flex h-12 cursor-pointer items-center gap-2.5 rounded-lg border bg-surface px-4 text-sm font-semibold text-text transition-colors",
              active ? "border-2 border-primary bg-primary-soft" : "border-border-strong hover:bg-surface-muted",
            )}
          >
            <span aria-hidden className={cn("size-2.5 rounded-full", dot[chip.tone ?? "neutral"])} />
            {chip.label}
            {chip.count !== undefined && <span className="text-lg font-extrabold tabular-nums">{chip.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
