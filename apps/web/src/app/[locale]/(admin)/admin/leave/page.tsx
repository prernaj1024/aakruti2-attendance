import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, Sunrise } from "@aakruti/ui";
import { AdminLeave } from "@/features/leave/components/admin-leave";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Leave" };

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
      <PageHeader icon={<Sunrise aria-hidden />} title={t.adminLeave.title} subtitle={t.adminLeave.subtitle} />
      <AdminLeave t={t} locale={locale} />
    </>
  );
}
