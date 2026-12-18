import type { HTMLAttributes, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";
import type { StatusTone } from "../lib/types";

/* ---------- StatusPill: coloured status that always carries a text label ---------- */

const pillTone: Record<StatusTone, string> = {
  success: "bg-status-success-bg text-status-success",
  warning: "bg-status-warning-bg text-status-warning",
  danger: "bg-status-danger-bg text-status-danger",
  info: "bg-status-info-bg text-status-info",
  night: "bg-status-night-bg text-status-night",
  neutral: "bg-status-neutral-bg text-status-neutral",
};

const dotTone: Record<StatusTone, string> = {
  success: "bg-status-success-solid",
  warning: "bg-status-warning-solid",
  danger: "bg-status-danger-solid",
  info: "bg-status-info-solid",
  night: "bg-status-night-solid",
  neutral: "bg-status-neutral-solid",
};

export type StatusPillProps = {
  tone: StatusTone;
  children: ReactNode;
  /** Show the coloured dot before the label. */
  dot?: boolean;
  size?: "sm" | "md";
  className?: string;
};

export function StatusPill({ tone, children, dot = true, size = "md", className }: StatusPillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-semibold",
        size === "md" ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs",
        pillTone[tone],
        className,
      )}
    >
      {dot && <span aria-hidden className={cn("size-2 rounded-full", dotTone[tone])} />}
      {children}
    </span>
  );
}

/* ---------- Badge: small count or tag ---------- */

const badgeVariants = cva("inline-flex items-center justify-center rounded-full font-bold tabular-nums", {
  variants: {
    variant: {
      primary: "bg-primary text-primary-text",
      soft: "bg-primary-soft text-text",
      neutral: "bg-surface-sunken text-text-subtle",
    },
    size: { sm: "min-w-5 h-5 px-1.5 text-xs", md: "min-w-6 h-6 px-2 text-sm" },
  },
  defaultVariants: { variant: "primary", size: "sm" },
});

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, size, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}

/* ---------- Avatar: initials (photos later) ---------- */

export type AvatarProps = {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

const avatarSize = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-14 text-lg" } as const;

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}

export function Avatar({ name, size = "md", className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-text",
        avatarSize[size],
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/* ---------- Card ---------- */

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-border bg-surface shadow-sm", className)} {...props} />;
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4", className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-md font-bold", className)} {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-5", className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5", className)}
      {...props}
    />
  );
}

/* ---------- Divider ---------- */

export function Divider({ className }: { className?: string }) {
  return <hr className={cn("border-0 border-t border-border", className)} />;
}

/* ---------- Skeleton ---------- */

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block animate-pulse rounded-md bg-surface-sunken", className)} />;
}

/* ---------- ProgressBar ---------- */

export type ProgressBarProps = {
  /** 0–100 */
  value: number;
  /** Accessible name, e.g. "Hours worked today". */
  label: string;
  tone?: "primary" | "success" | "night";
  className?: string;
};

const barTone = { primary: "bg-primary", success: "bg-status-success-solid", night: "bg-status-night-solid" } as const;

export function ProgressBar({ value, label, tone = "primary", className }: ProgressBarProps) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-sunken", className)}
    >
      <div className={cn("h-full rounded-full transition-[width]", barTone[tone])} style={{ width: `${v}%` }} />
    </div>
  );
}
