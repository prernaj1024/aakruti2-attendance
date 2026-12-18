import type { Metadata } from "next";
import { Suspense } from "react";
import { LayoutDashboard, PageHeader, Skeleton } from "@aakruti/ui";
import { TodayBoard } from "@/features/attendance/components/today-board";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Dashboard" };

export default function AdminTodayPage() {
  return (
    <main className="flex w-full max-w-6xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense
        fallback={
          <>
            <Skeleton className="h-12 w-60" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-96 w-full rounded-xl" />
          </>
        }
      >
        <Today />
      </Suspense>
    </main>
  );
}

async function Today() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireAdmin()]);
  const dateText = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  return (
    <>
      <PageHeader icon={<LayoutDashboard aria-hidden />} title={t.board.title} subtitle={dateText} />
      <TodayBoard t={t} locale={locale} />
    </>
  );
}
