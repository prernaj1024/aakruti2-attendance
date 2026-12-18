import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@aakruti/ui";
import { MyDocuments } from "@/features/documents/components/my-documents";
import { StaffPage } from "@/features/staff-app/components/staff-page";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Documents" };

export default function DocumentsPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 pt-6"><Skeleton className="h-60 w-full rounded-2xl" /></main>}>
      <Documents />
    </Suspense>
  );
}

async function Documents() {
  const [{ locale, t }] = await Promise.all([getDictionary(), requireStaff()]);
  return (
    <StaffPage title={t.documents.title} subtitle={t.documents.subtitle}>
      <MyDocuments t={t} locale={locale} />
    </StaffPage>
  );
}
