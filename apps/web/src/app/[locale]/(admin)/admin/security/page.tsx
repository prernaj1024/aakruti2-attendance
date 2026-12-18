import type { Metadata } from "next";
import { Suspense } from "react";
import { KeyRound, PageHeader, Skeleton } from "@aakruti/ui";
import { ProfileName } from "@/features/auth/components/profile-name";
import { TotpEnabled } from "@/features/auth/components/totp-enabled";
import { TotpSetup } from "@/features/auth/components/totp-setup";
import { totpStatus } from "@/features/auth/server/totp-service";
import { requireAdmin } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "Account security" };

export default function SecurityPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center px-5 py-10 md:py-16">
          <Skeleton className="h-[560px] w-full max-w-[560px] rounded-2xl" />
        </div>
      }
    >
      <SecurityContent />
    </Suspense>
  );
}

async function SecurityContent() {
  const [{ locale, t }, user] = await Promise.all([getDictionary(), requireAdmin({ allowMfaSetup: true })]);
  const status = await totpStatus(user.userId);

  // Not set up yet: one focused card, centered.
  if (!status.enabled || !status.enabledAt) {
    return (
      <main className="flex justify-center px-4 py-8 sm:px-5 md:py-16">
        <TotpSetup t={t} locale={locale} required={user.mfaSetupRequired} />
      </main>
    );
  }

  const dateFormat = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  });

  return (
    <main className="flex w-full max-w-3xl flex-col gap-7 px-5 py-8 md:px-10 md:py-10">
      <PageHeader icon={<KeyRound aria-hidden />} title={t.security.title} subtitle={t.security.subtitle} />
      <ProfileName t={t} name={user.name} />
      <TotpEnabled t={t} enabledOn={dateFormat.format(status.enabledAt)} backupLeft={status.remainingBackupCodes} />
    </main>
  );
}
