import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "../lib/cn";

/* ---------- Alert: inline message ---------- */

const alertTone = {
  info: { box: "bg-status-info-bg text-status-info", Icon: Info },
  success: { box: "bg-status-success-bg text-status-success", Icon: CheckCircle2 },
  warning: { box: "bg-status-warning-bg text-status-warning", Icon: AlertTriangle },
  danger: { box: "bg-status-danger-bg text-status-danger", Icon: XCircle },
} as const;

export type AlertProps = {
  tone?: keyof typeof alertTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function Alert({ tone = "info", title, children, action, className }: AlertProps) {
  const { box, Icon } = alertTone[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-md px-3.5 py-3 text-sm", box, className)}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ---------- EmptyState ---------- */

export type EmptyStateProps = {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-10 text-center", className)}>
      {icon && (
        <span className="mb-1 flex size-12 items-center justify-center rounded-full bg-surface-muted text-text-muted">
          {icon}
        </span>
      )}
      <p className="text-base font-semibold">{title}</p>
      {description && <p className="max-w-sm text-sm text-text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
