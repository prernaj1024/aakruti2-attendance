"use client";

import { cn } from "@aakruti/ui";

type Props<T extends string> = {
  tabs: { value: T; label: string; badge?: number }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
};

/** Segmented tabs for switching views inside a page. */
export function Tabs<T extends string>({ tabs, value, onChange, label, className }: Props<T>) {
  return (
    <div role="tablist" aria-label={label} className={cn("inline-flex w-fit gap-1 rounded-lg bg-surface-muted p-1", className)}>
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              "inline-flex h-10 cursor-pointer items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors",
              active ? "bg-surface text-text shadow-sm" : "text-text-muted hover:text-text",
            )}
          >
            {tab.label}
            {tab.badge ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-text tabular-nums">
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
