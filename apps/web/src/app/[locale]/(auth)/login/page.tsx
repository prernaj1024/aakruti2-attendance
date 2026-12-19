import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { QrLogin } from "@/features/auth/components/qr-login";
import { StaffLoginForm } from "@/features/auth/components/staff-login-form";
import { DemoLogin } from "@/features/demo/components/demo-login";
import { getDictionary } from "@/lib/i18n";
import { serverEnv } from "@/lib/server/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function StaffLoginPage() {
  const { locale, t } = await getDictionary();
  return (
    <AuthShell
      t={t}
      locale={locale}
      path="/login"
      title={t.auth.staffTitle}
      subtitle={t.auth.staffSubtitle}
      footer={
        <>
          <p className="text-text-muted">{t.auth.forgotPin}</p>
          <Link href={`/${locale}/admin/login`} className="font-semibold">
            {t.auth.adminLink}
          </Link>
        </>
      }
    >
      {serverEnv.demoMode && <DemoLogin t={t} locale={locale} />}
      <StaffLoginForm t={t} locale={locale} />
      <div className="flex items-center gap-3 text-xs font-semibold text-text-muted uppercase">
        <span className="h-px flex-1 bg-border" />
        {t.auth.or}
        <span className="h-px flex-1 bg-border" />
      </div>
      <QrLogin t={t} locale={locale} />
    </AuthShell>
  );
}
