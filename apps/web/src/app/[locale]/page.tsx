import Link from "next/link";
import { Button, LogoMark, Wordmark } from "@aakruti/ui";
import { getDictionary } from "@/lib/i18n";

export default async function Home() {
  const { locale, t } = await getDictionary();
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-6 px-5 text-center">
      <LogoMark size={64} />
      <Wordmark subtitle={t.app.company.toUpperCase()} />
      <p className="text-text-muted">{t.app.tagline}</p>
      <div className="flex w-full flex-col gap-3">
        <Button asChild size="lg" fullWidth>
          <Link href={`/${locale}/login`}>{t.auth.signIn}</Link>
        </Button>
        <Button asChild variant="secondary" fullWidth>
          <Link href={`/${locale}/admin/login`}>{t.auth.adminLink}</Link>
        </Button>
        {process.env.NODE_ENV !== "production" && (
          <Link href={`/${locale}/dev/ui`} className="text-sm">
            {t.devUi.title}
          </Link>
        )}
      </div>
    </main>
  );
}
