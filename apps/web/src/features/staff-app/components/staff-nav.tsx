"use client";

import { usePathname } from "next/navigation";
import type { Locale } from "@aakruti/i18n";
import { BottomNav, CalendarDays, Home, MoreHorizontal, ReceiptIndianRupee, Sunrise } from "@aakruti/ui";
import { NextLink } from "@/components/next-link";

type Props = {
  locale: Locale;
  labels: { nav: string; home: string; attendance: string; leave: string; payslips: string; more: string };
};

/** Staff app bottom bar (hidden on the full-screen scanner). */
export function StaffNav({ locale, labels }: Props) {
  const pathname = usePathname();
  if (pathname.endsWith("/check")) return null;
  const base = `/${locale}`;
  const items = [
    { href: `${base}/home`, label: labels.home, icon: <Home aria-hidden /> },
    { href: `${base}/attendance`, label: labels.attendance, icon: <CalendarDays aria-hidden /> },
    { href: `${base}/leave`, label: labels.leave, icon: <Sunrise aria-hidden /> },
    { href: `${base}/payslips`, label: labels.payslips, icon: <ReceiptIndianRupee aria-hidden /> },
    { href: `${base}/more`, label: labels.more, icon: <MoreHorizontal aria-hidden /> },
  ].map((item) => ({ ...item, active: pathname === item.href || pathname.startsWith(`${item.href}/`) }));
  // "More" also covers its sub-pages.
  const more = items[4]!;
  if (["/notifications", "/documents"].some((p) => pathname.startsWith(`${base}${p}`))) more.active = true;

  return (
    <>
      <div aria-hidden className="h-24" />
      <div className="fixed inset-x-0 bottom-0 z-30">
        <BottomNav className="mx-auto max-w-md shadow-[0_-4px_16px_rgba(61,41,26,0.06)]" label={labels.nav} items={items} linkComponent={NextLink} />
      </div>
    </>
  );
}
