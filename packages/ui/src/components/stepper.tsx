import { Fragment } from "react";
import { Check } from "lucide-react";
import { cn } from "../lib/cn";

export type StepperProps = {
  /** Step names, already translated. */
  steps: string[];
  /** Zero-based index of the step the user is on. */
  current: number;
  /** Accessible name, e.g. "Setup progress". */
  label: string;
  className?: string;
};

/** Progress through a multi-step flow: done ✓ · current (gold) · upcoming. */
export function Stepper({ steps, current, label, className }: StepperProps) {
  return (
    <ol aria-label={label} className={cn("flex items-center gap-2 sm:gap-3", className)}>
      {steps.map((step, i) => {
        const state = i < current ? "done" : i === current ? "current" : "upcoming";
        return (
          <Fragment key={step}>
            {i > 0 && (
              <li aria-hidden className={cn("h-0.5 min-w-4 flex-1 rounded-full", i <= current ? "bg-status-success-solid" : "bg-border")} />
            )}
            <li aria-current={state === "current" ? "step" : undefined} className="flex shrink-0 items-center gap-2">
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full text-sm font-bold tabular-nums",
                  state === "done" && "bg-status-success-solid text-white",
                  state === "current" && "bg-primary text-primary-text ring-4 ring-primary-soft",
                  state === "upcoming" && "border-2 border-border-strong bg-surface text-text-muted",
                )}
              >
                {state === "done" ? <Check className="size-4" strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span
                className={cn(
                  "text-sm whitespace-nowrap",
                  state === "current" ? "font-bold text-text" : "font-medium text-text-muted",
                  state !== "current" && "hidden sm:inline",
                )}
              >
                {step}
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
