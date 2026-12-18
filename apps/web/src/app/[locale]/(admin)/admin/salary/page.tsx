import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, Wallet } from "@aakruti/ui";
import { SalaryRun } from "@/features/salary/components/salary-run";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { todayWorkDate } from "@aakruti/server";

export const metadata: Metadata = { title: "Salary" };

export default function Page() {
  return (
    <main className="flex w-full max-w-7xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Content  />
      </Suspense>
    </main>
  );
}

async function Content() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireAdmin()]);
  const current = todayWorkDate().slice(0, 7);
  // Open on last month — the one usually being paid.
  const [y, m] = current.split("-").map(Number) as [number, number];
  const previous = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  return (
    <>
      <PageHeader icon={<Wallet aria-hidden />} title={t.salary.title} subtitle={t.salary.subtitle} />
      <SalaryRun t={t} locale={locale} currentMonth={current} defaultMonth={previous} />
    </>
  );
}
