import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { ArrowLeft, PageHeader, Skeleton, Plus } from "@aakruti/ui";
import { NewStaffForm } from "@/features/staff/components/new-staff-form";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Add staff" };

export default function NewStaffPage() {
  return (
    <main className="flex w-full max-w-2xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <NewStaff />
      </Suspense>
    </main>
  );
}

async function NewStaff() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireAdmin()]);
  return (
    <>
      <Link href={`/${locale}/admin/staff`} className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold no-underline">
        <ArrowLeft className="size-4" aria-hidden />
        {t.staff.back}
      </Link>
      <PageHeader icon={<Plus aria-hidden />} title={t.staff.newTitle} subtitle={t.staff.newSubtitle} />
      <NewStaffForm t={t} locale={locale} />
    </>
  );
}
