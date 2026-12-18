import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { format, otherLocale } from "@aakruti/i18n";
import { Avatar, Badge, Card, ChevronRight, ClipboardCheck, FileText, LanguageSwitch, Skeleton } from "@aakruti/ui";
import { NextLink } from "@/components/next-link";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { StaffPage } from "@/features/staff-app/components/staff-page";
import { requireStaff } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

export const metadata: Metadata = { title: "More" };

export default function MorePage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-md px-4 pt-6"><Skeleton className="h-80 w-full rounded-2xl" /></main>}>
      <More />
    </Suspense>
  );
}

function Item({ href, icon, label, badge }: { href: string; icon: ReactNode; label: string; badge?: number }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-4 text-text no-underline hover:bg-surface-muted">
      <span className="flex size-10 items-center justify-center rounded-full bg-surface-muted [&>svg]:size-5">{icon}</span>
      <span className="flex-1 font-semibold">{label}</span>
      {badge ? <Badge>{badge}</Badge> : null}
      <ChevronRight className="size-5 text-text-muted" aria-hidden />
    </Link>
  );
}

async function More() {
  const [{ locale, t }, user] = await Promise.all([getDictionary(), requireStaff()]);
  return (
    <StaffPage title={t.more.title}>
      <Card className="flex items-center gap-3 rounded-2xl p-4">
        <Avatar name={user.name} size="lg" />
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-lg font-bold">{user.name}</span>
          <span className="font-en text-sm text-text-muted">{user.phone}</span>
        </div>
      </Card>
      <Card className="divide-y divide-border overflow-hidden rounded-2xl">
        <Item href={`/${locale}/documents`} icon={<FileText aria-hidden />} label={t.more.documents} />
        <Item href={`/${locale}/attendance`} icon={<ClipboardCheck aria-hidden />} label={t.more.corrections} />
      </Card>
      <Card className="flex items-center justify-between gap-3 rounded-2xl p-4">
        <span className="font-semibold">{t.more.language}</span>
        <LanguageSwitch current={locale} otherHref={`/${otherLocale(locale)}/more`} label={t.common.switchLanguage} linkComponent={NextLink} />
      </Card>
      <SignOutButton label={t.auth.signOut} redirectTo={`/${locale}/login`} variant="secondary" size="lg" />
      <p className="text-center text-xs text-text-muted">{format(t.staffHome.signedInAs, { name: user.name })}</p>
    </StaffPage>
  );
}
