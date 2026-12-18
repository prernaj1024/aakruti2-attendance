import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@aakruti/ui";
import { todayWorkDate } from "@aakruti/server";
import { MyLeave } from "@/features/leave/components/my-leave";
import { StaffPage } from "@/features/staff-app/components/staff-page";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Leave" };

export default function LeavePage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 pt-6"><Skeleton className="h-[480px] w-full rounded-2xl" /></main>}>
      <Leave />
    </Suspense>
  );
}

async function Leave() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireStaff()]);
  return (
    <StaffPage title={t.leave.title} subtitle={t.leave.subtitle}>
      <MyLeave t={t} locale={locale} today={todayWorkDate()} />
    </StaffPage>
  );
}
