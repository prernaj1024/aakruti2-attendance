import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, Moon } from "@aakruti/ui";
import { NightReport } from "@/features/attendance/components/night-report";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { todayWorkDate } from "@aakruti/server";

export const metadata: Metadata = { title: "Night shifts" };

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
  return (
    <>
      <PageHeader icon={<Moon aria-hidden />} title={t.night.title} subtitle={t.night.subtitle} />
      <NightReport t={t} locale={locale} currentMonth={todayWorkDate().slice(0, 7)} />
    </>
  );
}
