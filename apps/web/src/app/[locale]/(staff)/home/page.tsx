import type { Metadata } from "next";
import { Suspense } from "react";
import { format, otherLocale } from "@aakruti/i18n";
import { LanguageSwitch, LogoMark, Skeleton } from "@aakruti/ui";
import { NextLink } from "@/components/next-link";
import { StaffToday } from "@/features/attendance/components/staff-today";
import { today } from "@/features/attendance/server/service";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Home" };

/** Staff home: today's check-in status, night-shift toggle and this month's counts. */
export default function StaffHomePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 px-4 pt-5 pb-8">
      <Suspense
        fallback={
          <>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-80 w-full rounded-2xl" />
          </>
        }
      >
        <StaffHome />
      </Suspense>
    </main>
  );
}

async function StaffHome() {
  const [{ locale, t }, user] = await Promise.all([getDictionary(), requireStaff()]);
  const data = await today(user.userId);
  return (
    <>
      <header className="flex items-center gap-3 pr-16">
        <LogoMark size={44} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-lg font-bold">{format(t.staffHome.greeting, { name: user.name.split(" ")[0] ?? user.name })}</span>
          <span className="text-sm text-text-muted">{t.app.tagline}</span>
        </div>
        <LanguageSwitch current={locale} otherHref={`/${otherLocale(locale)}/home`} label={t.common.switchLanguage} linkComponent={NextLink} />
      </header>
      <StaffToday t={t} locale={locale} data={data} />
    </>
  );
}
