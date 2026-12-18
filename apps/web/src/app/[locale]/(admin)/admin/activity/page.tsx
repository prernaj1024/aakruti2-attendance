import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, History } from "@aakruti/ui";
import { ActivityLog } from "@/features/admin/components/activity-log";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Activity log" };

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
      <PageHeader icon={<History aria-hidden />} title={t.activity.title} subtitle={t.activity.subtitle} />
      <ActivityLog t={t} locale={locale} />
    </>
  );
}
