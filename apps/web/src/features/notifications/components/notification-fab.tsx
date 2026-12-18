"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { Locale, Messages } from "@aakruti/i18n";
import { Bell, cn, IconButton, X } from "@aakruti/ui";
import { NotificationList } from "./notification-list";

type Props = {
  t: Messages;
  locale: Locale;
  unread: number;
  /** Staff app: top right of the phone-width column, level with the page title; hidden on the scanner. */
  staff?: boolean;
};

/** Floating bell (bottom-right) with the unread count; opens the notification list in a panel. */
export function NotificationFab({ t, locale, unread, staff = false }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  if (staff && pathname.endsWith("/check")) return null;
  // Staff pages are a centred 28rem column with the bottom menu below.
  const right = staff ? "right-[max(1rem,calc(50vw-14rem+1rem))]" : "right-4 md:right-6";

  return (
    <>
      {open && (
        <div
          ref={panel}
          role="dialog"
          aria-label={t.notifications.title}
          className={cn(
            "fixed z-50 flex w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-xl",
            right,
            staff ? "top-[4.5rem] max-h-[calc(100dvh-11rem)]" : "bottom-24 max-h-[70vh]",
          )}
          // Following a notification's link closes the panel.
          onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2.5">
            <h2 className="text-md font-bold">{t.notifications.title}</h2>
            <IconButton variant="ghost" aria-label={t.common.close} icon={<X className="size-4" aria-hidden />} onClick={() => setOpen(false)} />
          </div>
          <div className="overflow-y-auto p-3">
            <NotificationList t={t} locale={locale} />
          </div>
        </div>
      )}
      <button
        ref={button}
        type="button"
        aria-label={t.notifications.title}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "fixed z-50 flex size-14 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-text shadow-lg ring-4 ring-background transition-transform hover:scale-105",
          right,
          staff ? "top-5 size-11 shadow-md ring-0" : "bottom-5 md:bottom-6",
        )}
      >
        <Bell className="size-6" aria-hidden />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-status-danger-solid px-1.5 text-xs font-bold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
    </>
  );
}
