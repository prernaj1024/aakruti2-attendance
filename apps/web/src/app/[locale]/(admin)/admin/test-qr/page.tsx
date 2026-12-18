import type { Metadata } from "next";
import { Suspense } from "react";
import { QrCode, PageHeader, Skeleton } from "@aakruti/ui";
import { TestQr } from "@/features/attendance/components/test-qr";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Test QR" };

export default function Page() {
  return (
    <main className="flex w-full max-w-3xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Content />
      </Suspense>
    </main>
  );
}

async function Content() {
  const [{ t }] = await Promise.all([getDictionary(), requireAdmin()]);
  return (
    <>
      <PageHeader icon={<QrCode aria-hidden />} title={t.testQr.title} subtitle={t.testQr.subtitle} />
      <TestQr t={t} />
    </>
  );
}
