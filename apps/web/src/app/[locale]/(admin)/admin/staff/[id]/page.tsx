import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Skeleton } from "@aakruti/ui";
import { StaffDetail } from "@/features/staff/components/staff-detail";
import { getStaff } from "@/features/staff/server/service";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";
import { todayWorkDate } from "@aakruti/server";
import { AppError } from "@/lib/server/errors";

export const metadata: Metadata = { title: "Staff details" };

export default function StaffDetailPage({ params }: PageProps<"/[locale]/admin/staff/[id]">) {
  return (
    <main className="flex w-full max-w-6xl flex-col gap-5 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-2xl" />}>
        <Detail params={params} />
      </Suspense>
    </main>
  );
}

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const [{ locale, t }, admin, { id }] = await Promise.all([getDictionary(), requireAdmin(), params]);
  const staff = await getStaff(admin.userId, id).catch((err) => {
    if (err instanceof AppError && err.code === "not_found") notFound();
    throw err;
  });
  return (
    <>
      <Link href={`/${locale}/admin/staff`} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold no-underline">
        <ArrowLeft className="size-4" aria-hidden />
        {t.staff.back}
      </Link>
      <StaffDetail t={t} locale={locale} staff={staff} currentMonth={todayWorkDate().slice(0, 7)} />
    </>
  );
}
