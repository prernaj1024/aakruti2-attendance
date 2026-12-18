import type { ReactNode } from "react";
import { otherLocale, type Locale, type Messages } from "@aakruti/i18n";
import { LanguageSwitch, LogoMark, Wordmark } from "@aakruti/ui";
import { NextLink } from "@/components/next-link";

type Props = {
  t: Messages;
  locale: Locale;
  /** Path after the locale, e.g. "/login" — used for the language switch. */
  path: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
};

/** Centered card used by every sign-in screen. Mobile-first. */
export function AuthShell({ t, locale, path, title, subtitle, children, footer }: Props) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between px-5 pt-5">
        <span className="flex items-center gap-2.5">
          <LogoMark size={40} />
          <Wordmark subtitle={t.app.company.toUpperCase()} />
        </span>
        <LanguageSwitch
          current={locale}
          otherHref={`/${otherLocale(locale)}${path}`}
          label={t.common.switchLanguage}
          linkComponent={NextLink}
        />
      </header>
      <main className="flex flex-1 items-start justify-center px-5 pt-10 pb-10 sm:items-center sm:pt-0">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-extrabold">{title}</h1>
            {subtitle && <p className="text-sm text-text-muted">{subtitle}</p>}
          </div>
          {children}
          {footer && <div className="flex flex-col items-center gap-3 text-center text-sm">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
