import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import type { StatusTone } from "../lib/types";

/* ---------- PageHeader ---------- */

export type PageHeaderProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** Optional icon shown in a soft gold tile before the title. */
  icon?: ReactNode;
  className?: string;
};

export function PageHeader({ title, subtitle, actions, icon, className }: PageHeaderProps) {
  return (
    <header className={cn("flex flex-wrap items-center justify-between gap-4", className)}>
      <div className="flex min-w-0 items-center gap-4">
        {icon && (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-text [&>svg]:size-6">
            {icon}
          </span>
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          {subtitle && <p className="text-sm text-text-muted">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </header>
  );
}

/* ---------- StatCard: one number with a label ---------- */

const statTone: Partial<Record<StatusTone, string>> = {
  warning: "border-status-warning-bg bg-status-warning-bg text-status-warning",
  danger: "border-status-danger-bg bg-status-danger-bg text-status-danger",
  success: "border-status-success-bg bg-status-success-bg text-status-success",
  info: "border-status-info-bg bg-status-info-bg text-status-info",
  night: "border-status-night-bg bg-status-night-bg text-status-night",
};

export type StatCardProps = {
  value: ReactNode;
  label: ReactNode;
  tone?: StatusTone;
  className?: string;
  /** Makes the card a filter button (e.g. "show only late days"). */
  onClick?: () => void;
  /** Shown as the active filter. */
  selected?: boolean;
};

export function StatCard({ value, label, tone, className, onClick, selected }: StatCardProps) {
  const classes = cn(
    "flex flex-col items-center gap-0.5 rounded-lg border border-border bg-surface px-1.5 py-3 text-center",
    tone && statTone[tone],
    onClick && "cursor-pointer transition-shadow hover:shadow-md",
    selected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
    className,
  );
  const body = (
    <>
      <span className="text-lg font-bold tabular-nums">{value}</span>
      <span className={cn("text-xs", tone ? "opacity-90" : "text-text-muted")}>{label}</span>
    </>
  );
  if (!onClick) return <div className={classes}>{body}</div>;
  return (
    <button type="button" onClick={onClick} aria-pressed={selected ?? false} className={classes}>
      {body}
    </button>
  );
}
