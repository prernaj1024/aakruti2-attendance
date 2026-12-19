import type { Metadata } from "next";
import Link from "next/link";
import { AdminLoginForm } from "@/features/auth/components/admin-login-form";
import { AuthShell } from "@/features/auth/components/auth-shell";
import { DemoLogin } from "@/features/demo/components/demo-login";
import { getDictionary } from "@/lib/i18n";
import { serverEnv } from "@/lib/server/env";

export const metadata: Metadata = { title: "Admin sign in" };

export default async function AdminLoginPage() {
  const { locale, t } = await getDictionary();
  return (
    <AuthShell
      t={t}
      locale={locale}
      path="/admin/login"
      title={t.auth.adminTitle}
      subtitle={t.auth.adminSubtitle}
      footer={
        <Link href={`/${locale}/login`} className="font-semibold">
          {t.auth.staffLink}
        </Link>
      }
    >
      {serverEnv.demoMode && <DemoLogin t={t} locale={locale} />}
      <AdminLoginForm t={t} locale={locale} />
    </AuthShell>
  );
}
