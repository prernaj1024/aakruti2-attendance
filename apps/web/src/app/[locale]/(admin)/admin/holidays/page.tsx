import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, Gift } from "@aakruti/ui";
import { HolidayManager } from "@/features/leave/components/holiday-manager";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { todayWorkDate } from "@aakruti/server";

export const metadata: Metadata = { title: "Holidays" };

export default function Page() {
  return (
    <main className="flex w-full max-w-5xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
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
      <PageHeader icon={<Gift aria-hidden />} title={t.holidays.title} subtitle={t.holidays.subtitle} />
      <HolidayManager t={t} locale={locale} today={todayWorkDate()} />
    </>
  );
}
