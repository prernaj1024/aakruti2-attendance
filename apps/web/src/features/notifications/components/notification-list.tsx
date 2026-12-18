"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { NotificationListResponse, NotificationView } from "@aakruti/core/notifications";
import { format, type Locale, type Messages } from "@aakruti/i18n";
import { Alert, Bell, Button, Card, CheckCheck, cn, EmptyState, Skeleton } from "@aakruti/ui";
import { formatDate, formatMonth } from "@/features/attendance/components/format";
import { api } from "@/lib/api-client";
import { useApiData } from "@/lib/use-api";

type Props = { t: Messages; locale: Locale };

const DATE_KEYS = ["date", "from", "to", "expires"];

/** Notification text in the reader's language, with dates and months formatted for them. */
export function notificationText(t: Messages, locale: Locale, n: NotificationView): string {
  const params: Record<string, string | number> = { ...n.params };
  for (const key of DATE_KEYS) {
    const v = params[key];
    if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) params[key] = formatDate(v, locale, { day: "numeric", month: "short" });
  }
  if (typeof params.month === "string") params.month = formatMonth(params.month, locale);
  const template = (t.notifications as Record<string, string>)[n.type] ?? n.type;
  return format(template, params);
}

const timeAgo = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));

/** In-app notifications (staff and admin). Opening one marks it read. */
export function NotificationList({ t, locale }: Props) {
  const router = useRouter();
  const { data, error, setData } = useApiData<NotificationListResponse>(t, "/notifications");
  const [busy, setBusy] = useState(false);

  async function markAll() {
    setBusy(true);
    try {
      setData(await api<NotificationListResponse>("/notifications", { body: {} }));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="danger">{error}</Alert>}
      {data && data.unread > 0 && (
        <Button variant="secondary" size="sm" className="self-end" loading={busy} leadingIcon={<CheckCheck className="size-4" aria-hidden />} onClick={markAll}>
          {t.notifications.markAll}
        </Button>
      )}
      {!data && <Skeleton className="h-40 w-full rounded-xl" />}
      {data && data.rows.length === 0 && <EmptyState icon={<Bell className="size-6" aria-hidden />} title={t.notifications.empty} />}
      {data && data.rows.length > 0 && (
        <Card className="divide-y divide-border overflow-hidden rounded-xl">
          {data.rows.map((n) => {
            const body = (
              <>
                <span aria-hidden className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-primary")} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className={cn("text-sm", !n.read && "font-semibold")}>{notificationText(t, locale, n)}</span>
                  <span className="text-xs text-text-muted">{timeAgo(n.createdAt, locale)}</span>
                </span>
              </>
            );
            const open = () => {
              if (!n.read) void api("/notifications", { body: { id: n.id } }).then(() => router.refresh());
            };
            return n.href ? (
              <Link key={n.id} href={`/${locale}${n.href}`} onClick={open} className="flex gap-3 px-4 py-3.5 text-text no-underline hover:bg-surface-muted">
                {body}
              </Link>
            ) : (
              <button key={n.id} type="button" onClick={open} className="flex w-full cursor-pointer gap-3 px-4 py-3.5 text-left hover:bg-surface-muted">
                {body}
              </button>
            );
          })}
        </Card>
      )}
    </div>
  );
}
