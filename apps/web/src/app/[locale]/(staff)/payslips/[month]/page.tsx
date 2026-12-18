import type { Metadata } from "next";
import { formatMonth } from "@/features/attendance/components/format";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MONTH_RE } from "@aakruti/core/calendar";
import { ArrowLeft, Button, Card, Download, Skeleton } from "@aakruti/ui";
import { PayslipBreakdown } from "@/features/salary/components/payslip-breakdown";
import { payslip } from "@/features/salary/server/service";
import { StaffPage } from "@/features/staff-app/components/staff-page";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { AppError } from "@/lib/server/errors";

export const metadata: Metadata = { title: "Payslip" };

export default function PayslipPage({ params }: PageProps<"/[locale]/payslips/[month]">) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 pt-6"><Skeleton className="h-[520px] w-full rounded-2xl" /></main>}>
      <Payslip params={params} />
    </Suspense>
  );
}

async function Payslip({ params }: { params: Promise<{ month: string }> }) {
  const [{ locale, t }, user, { month }] = await Promise.all([getDictionary(), requireStaff(), params]);
  if (!MONTH_RE.test(month)) notFound();
  const view = await payslip({ userId: user.userId, isAdmin: false }, user.userId, month).catch((err) => {
    if (err instanceof AppError && err.code === "not_found") notFound();
    throw err;
  });
  return (
    <StaffPage
      title={formatMonth(month, locale)}
      subtitle={t.payslip.title}
      action={
        <Link href={`/${locale}/payslips`} aria-label={t.common.back} className="inline-flex size-11 items-center justify-center rounded-full border border-border-strong bg-surface text-text">
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
      }
    >
      <Card className="rounded-2xl p-5">
        <PayslipBreakdown t={t} locale={locale} b={view.breakdown} adjustments={view.adjustments} showRates={false} />
      </Card>
      <Button asChild size="lg" variant="secondary">
        <a href={`/api/v1/payslips/${month}/pdf`} download>
          <Download className="size-5" aria-hidden />
          {t.payslip.download}
        </a>
      </Button>
    </StaffPage>
  );
}
