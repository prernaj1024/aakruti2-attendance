import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, CalendarCheck } from "@aakruti/ui";
import { AdminAttendance } from "@/features/attendance/components/admin-attendance";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { todayWorkDate } from "@aakruti/server";

export const metadata: Metadata = { title: "Attendance" };

export default function Page({ searchParams }: PageProps<"/[locale]/admin/attendance">) {
  return (
    <main className="flex w-full max-w-7xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ locale, t }, sp] = await Promise.all([getDictionary(), searchParams, requireAdmin()]);
  const today = todayWorkDate();
  return (
    <>
      <PageHeader icon={<CalendarCheck aria-hidden />} title={t.adminAttendance.title} subtitle={t.adminAttendance.subtitle} />
      <AdminAttendance t={t} locale={locale} today={today} initialTab={sp.tab === "corrections" ? "corrections" : "grid"} />
    </>
  );
}
