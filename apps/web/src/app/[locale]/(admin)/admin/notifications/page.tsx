import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, Bell } from "@aakruti/ui";
import { NotificationList } from "@/features/notifications/components/notification-list";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Notifications" };

export default function Page() {
  return (
    <main className="flex w-full max-w-4xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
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
      <PageHeader icon={<Bell aria-hidden />} title={t.notifications.title} />
      <NotificationList t={t} locale={locale} />
    </>
  );
}
