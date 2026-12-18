import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Button, PageHeader, Plus, Skeleton, Users } from "@aakruti/ui";
import { StaffList } from "@/features/staff/components/staff-list";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return (
    <main className="flex w-full max-w-6xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Staff />
      </Suspense>
    </main>
  );
}

async function Staff() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireAdmin()]);
  return (
    <>
      <PageHeader
        icon={<Users aria-hidden />}
        title={t.staff.title}
        subtitle={t.staff.subtitle}
        actions={
          <Button asChild>
            <Link href={`/${locale}/admin/staff/new`}>
              <Plus className="size-4" aria-hidden />
              {t.staff.add}
            </Link>
          </Button>
        }
      />
      <StaffList t={t} locale={locale} />
    </>
  );
}
