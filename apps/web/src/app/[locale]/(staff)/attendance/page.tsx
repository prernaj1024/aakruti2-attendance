import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@aakruti/ui";
import { todayWorkDate } from "@aakruti/server";
import { MyCalendar } from "@/features/attendance/components/my-calendar";
import { StaffPage } from "@/features/staff-app/components/staff-page";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "My attendance" };

export default function AttendancePage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 pt-6"><Skeleton className="h-[480px] w-full rounded-2xl" /></main>}>
      <Attendance />
    </Suspense>
  );
}

async function Attendance() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireStaff()]);
  return (
    <StaffPage title={t.calendar.title} subtitle={t.calendar.subtitle}>
      <MyCalendar t={t} locale={locale} today={todayWorkDate()} currentMonth={todayWorkDate().slice(0, 7)} />
    </StaffPage>
  );
}
