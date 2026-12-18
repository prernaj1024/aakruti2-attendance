import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Skeleton, Settings } from "@aakruti/ui";
import { SettingsPanel, type SettingsTab } from "@/features/settings/components/settings-panel";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Settings" };

const TABS: SettingsTab[] = ["shift", "leave", "kiosks", "workshop"];

export default function Page({ searchParams }: PageProps<"/[locale]/admin/settings">) {
  return (
    <main className="flex w-full max-w-4xl flex-col gap-6 px-5 py-8 md:px-10 md:py-10">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-2xl" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ locale, t }, sp] = await Promise.all([getDictionary(), searchParams, requireAdmin()]);
  const tab = TABS.find((x) => x === sp.tab);
  return (
    <>
      <PageHeader icon={<Settings aria-hidden />} title={t.settings.title} subtitle={t.settings.subtitle} />
      <SettingsPanel t={t} locale={locale} initialTab={tab} />
    </>
  );
}
