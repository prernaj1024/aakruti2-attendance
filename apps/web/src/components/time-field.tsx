"use client";

import { useId, useState } from "react";
import type { Messages } from "@aakruti/i18n";
import { cn, Label, Select } from "@aakruti/ui";
import { useClock } from "@/lib/clock";

const pad = (n: number) => String(n).padStart(2, "0");
const MINUTES = Array.from({ length: 60 }, (_, i) => ({ value: String(i), label: pad(i) }));

/** "12-hour | 24-hour" switch; the choice is remembered on this device and used for every time on screen. */
export function ClockToggle({ t, className }: { t: Messages; className?: string }) {
  const [clock, setClock] = useClock();
  const btn = (on: boolean) =>
    cn("h-8 cursor-pointer rounded-full px-3 text-xs font-semibold", on ? "bg-primary text-primary-text" : "text-text-muted hover:text-text");
  return (
    <div role="group" aria-label={t.clock.label} className={cn("inline-flex items-center rounded-full border border-border bg-surface-muted p-0.5", className)}>
      <button type="button" aria-pressed={clock === "12"} className={btn(clock === "12")} onClick={() => setClock("12")}>
        {t.clock.h12}
      </button>
      <button type="button" aria-pressed={clock === "24"} className={btn(clock === "24")} onClick={() => setClock("24")}>
        {t.clock.h24}
      </button>
    </div>
  );
}

type Props = {
  t: Messages;
  name: string;
  label: string;
  hint?: string;
  /** "HH:MM" (24-hour) or "" for empty. */
  defaultValue?: string;
  /** Half of the day picked first when the field starts empty (e.g. "pm" for a check-out). */
  defaultPeriod?: "am" | "pm";
};

/**
 * Time entry that follows the 12 / 24-hour choice: hour, minute, and AM / PM in 12-hour mode.
 * Always posts `name` as 24-hour "HH:MM" (or "" when no hour is picked), so the server gets the exact time.
 */
export function TimeField({ t, name, label, hint, defaultValue = "", defaultPeriod = "am" }: Props) {
  const id = useId();
  const [clock] = useClock();
  const [hour, setHour] = useState<number | null>(defaultValue ? Number(defaultValue.slice(0, 2)) : null);
  const [minute, setMinute] = useState(defaultValue ? Number(defaultValue.slice(3, 5)) : 0);
  const [period, setPeriod] = useState<"am" | "pm">(defaultValue ? (Number(defaultValue.slice(0, 2)) >= 12 ? "pm" : "am") : defaultPeriod);

  const twelve = clock === "12";
  const hourOptions = twelve
    ? Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))
    : Array.from({ length: 24 }, (_, i) => ({ value: String(i), label: pad(i) }));
  const hourValue = hour === null ? "" : twelve ? String(hour % 12 || 12) : String(hour);
  const value = hour === null ? "" : `${pad(hour)}:${pad(minute)}`;

  const pickHour = (v: string) => {
    if (v === "") return setHour(null);
    const n = Number(v);
    if (!twelve) {
      setHour(n);
      setPeriod(n >= 12 ? "pm" : "am");
    } else setHour((n % 12) + (period === "pm" ? 12 : 0));
  };
  const pickPeriod = (p: "am" | "pm") => {
    setPeriod(p);
    if (hour !== null) setHour((hour % 12) + (p === "pm" ? 12 : 0));
  };
  const periodBtn = (p: "am" | "pm") =>
    cn(
      "h-full cursor-pointer px-2.5 text-sm font-semibold first:rounded-l-md last:rounded-r-md",
      period === p ? "bg-primary text-primary-text" : "bg-surface text-text-muted hover:text-text",
    );

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-h`}>{label}</Label>
      <input type="hidden" name={name} value={value} />
      <div className="flex items-center gap-1.5">
        <Select
          id={`${id}-h`}
          aria-label={`${label}: ${t.clock.hour}`}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="w-[4.25rem] px-2.5 pr-7 font-en"
          value={hourValue}
          onChange={(e) => pickHour(e.target.value)}
          options={[{ value: "", label: "--" }, ...hourOptions]}
        />
        <span aria-hidden className="font-bold">
          :
        </span>
        <Select
          aria-label={`${label}: ${t.clock.minute}`}
          className="w-[4.25rem] px-2.5 pr-7 font-en"
          value={String(minute)}
          disabled={hour === null}
          onChange={(e) => setMinute(Number(e.target.value))}
          options={MINUTES}
        />
        {twelve && (
          <div role="group" aria-label={`${label}: ${t.clock.am} / ${t.clock.pm}`} className="flex h-11 rounded-md border border-border-strong">
            <button type="button" aria-pressed={period === "am"} className={periodBtn("am")} onClick={() => pickPeriod("am")}>
              {t.clock.am}
            </button>
            <button type="button" aria-pressed={period === "pm"} className={periodBtn("pm")} onClick={() => pickPeriod("pm")}>
              {t.clock.pm}
            </button>
          </div>
        )}
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
