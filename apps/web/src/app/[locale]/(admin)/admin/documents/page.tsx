import type { Metadata } from "next";
import { Suspense } from "react";
import { FileText, PageHeader, Skeleton } from "@aakruti/ui";
import { DocumentsOverview } from "@/features/documents/components/documents-overview";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return (
    <main className="flex w-full max-w-7xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireAdmin()]);
  return (
    <>
      <PageHeader icon={<FileText aria-hidden />} title={t.documents.title} subtitle={t.documents.adminSubtitle} />
      <DocumentsOverview t={t} locale={locale} />
    </>
  );
}
