"use client";

import { forwardRef, useState } from "react";
import { cn } from "../lib/cn";

export type OtpInputProps = {
  value: string;
  onChange: (value: string) => void;
  /** Number of boxes (default 6). */
  length?: number;
  id?: string;
  name?: string;
  /** Accessible name when there is no visible <label for={id}>. */
  "aria-label"?: string;
  "aria-describedby"?: string;
  invalid?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Called once all boxes are filled. */
  onComplete?: (value: string) => void;
  className?: string;
};

/**
 * One box per digit, backed by a single real input laid over the boxes —
 * so typing, backspace, paste, phone auto-fill and screen readers all work
 * exactly like a normal field.
 */
export const OtpInput = forwardRef<HTMLInputElement, OtpInputProps>(function OtpInput(
  { value, onChange, length = 6, invalid, disabled, onComplete, className, ...inputProps },
  ref,
) {
  const [focused, setFocused] = useState(false);
  const digits = value.split("");
  const activeIndex = Math.min(value.length, length - 1);

  return (
    <div className={cn("relative flex w-full gap-2 sm:gap-3", className)}>
      {Array.from({ length }, (_, i) => {
        const char = digits[i];
        const active = focused && i === activeIndex;
        return (
          <div
            key={i}
            aria-hidden
            className={cn(
              "flex h-14 min-w-0 flex-1 items-center justify-center rounded-lg border-2 bg-surface font-en text-2xl font-bold tabular-nums transition-[border-color,box-shadow] duration-150 sm:h-16",
              invalid
                ? "border-status-danger-solid"
                : active
                  ? "border-primary ring-4 ring-primary-soft"
                  : char
                    ? "border-border-strong"
                    : "border-border",
              disabled && "bg-surface-muted opacity-70",
            )}
          >
            {char ?? (active ? <span className="h-7 w-0.5 animate-pulse rounded-full bg-text" /> : null)}
          </div>
        );
      })}
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        maxLength={length}
        spellCheck={false}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, "").slice(0, length);
          onChange(next);
          if (next.length === length) onComplete?.(next);
        }}
        // Keep the caret at the end so the highlighted box always matches.
        onSelect={(e) => {
          const el = e.currentTarget;
          if (el.selectionStart !== el.value.length) el.setSelectionRange(el.value.length, el.value.length);
        }}
        className="absolute inset-0 h-full w-full cursor-text appearance-none border-0 bg-transparent text-transparent caret-transparent opacity-0 outline-none selection:bg-transparent"
        {...inputProps}
      />
    </div>
  );
});

/* ---------- ProgressDashes: compact "step 2 of 3" ---------- */

export type ProgressDashesProps = {
  total: number;
  /** Zero-based current step. */
  current: number;
  /** Screen-reader text, e.g. "Step 2 of 3". */
  label: string;
  className?: string;
};

export function ProgressDashes({ total, current, label, className }: ProgressDashesProps) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={cn(
            "h-1 rounded-full transition-all duration-300",
            i === current ? "w-7 bg-primary" : i < current ? "w-3 bg-primary/60" : "w-3 bg-border",
          )}
        />
      ))}
    </div>
  );
}
