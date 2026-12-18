import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Card, ChevronRight, EmptyState, ReceiptIndianRupee, Skeleton } from "@aakruti/ui";
import { formatMonth, formatRupees } from "@/features/attendance/components/format";
import { myPayslips } from "@/features/salary/server/service";
import { StaffPage } from "@/features/staff-app/components/staff-page";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Payslips" };

export default function PayslipsPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 pt-6"><Skeleton className="h-80 w-full rounded-2xl" /></main>}>
      <Payslips />
    </Suspense>
  );
}

async function Payslips() {
  const [{ locale, t }, user] = await Promise.all([getDictionary(), requireStaff()]);
  const rows = await myPayslips(user.userId);
  return (
    <StaffPage title={t.payslip.title} subtitle={t.payslip.subtitle}>
      {rows.length === 0 ? (
        <Card className="rounded-2xl">
          <EmptyState icon={<ReceiptIndianRupee className="size-6" aria-hidden />} title={t.payslip.empty} />
        </Card>
      ) : (
        <Card className="divide-y divide-border overflow-hidden rounded-2xl">
          {rows.map((p) => (
            <Link key={p.month} href={`/${locale}/payslips/${p.month}`} className="flex items-center gap-3 px-4 py-4 text-text no-underline hover:bg-surface-muted">
              <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft">
                <ReceiptIndianRupee className="size-5" aria-hidden />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-semibold">{formatMonth(p.month, locale)}</span>
                <span className="text-sm text-text-muted">{t.payslip.net}</span>
              </span>
              <span className="text-lg font-extrabold tabular-nums">{formatRupees(p.netPaise, locale)}</span>
              <ChevronRight className="size-5 text-text-muted" aria-hidden />
            </Link>
          ))}
        </Card>
      )}
    </StaffPage>
  );
}
