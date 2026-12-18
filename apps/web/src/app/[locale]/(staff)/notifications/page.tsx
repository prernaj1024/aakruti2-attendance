import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@aakruti/ui";
import { NotificationList } from "@/features/notifications/components/notification-list";
import { StaffPage } from "@/features/staff-app/components/staff-page";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 pt-6"><Skeleton className="h-80 w-full rounded-2xl" /></main>}>
      <Notifications />
    </Suspense>
  );
}

async function Notifications() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireStaff()]);
  return (
    <StaffPage title={t.notifications.title}>
      <NotificationList t={t} locale={locale} />
    </StaffPage>
  );
}
