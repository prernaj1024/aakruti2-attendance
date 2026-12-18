"use client";

import { usePathname } from "next/navigation";
import { isLocale, otherLocale, type Locale } from "@aakruti/i18n";
import {
  Avatar,
  cn,
  CalendarCheck,
  FileText,
  Gift,
  QrCode,
  History,
  LanguageSwitch,
  LayoutDashboard,
  List,
  LogoMark,
  Moon,
  Settings,
  ShieldCheck,
  Sidebar,
  Sunrise,
  Users,
  Wallet,
  Wordmark,
} from "@aakruti/ui";
import { NextLink } from "@/components/next-link";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { useStoredFlag } from "@/lib/use-stored-flag";

type Props = {
  locale: Locale;
  user: { name: string };
  labels: {
    nav: string;
    today: string;
    staff: string;
    attendance: string;
    leave: string;
    nightShifts: string;
    salary: string;
    holidays: string;
    documents: string;
    testQr: string;
    settings: string;
    activity: string;
    security: string;
    company: string;
    role: string;
    signOut: string;
    switchLanguage: string;
    openMenu: string;
    closeMenu: string;
  };
  /** Waiting for the admin: corrections, leave requests, documents to review. */
  badges: { attendance: number; leave: number; documents: number };
  /** Before the authenticator is set up only the security page is reachable. */
  setupOnly: boolean;
};

/** Admin sidebar: brand, sections (current one highlighted), and the signed-in user. */
export function AdminNav({ locale, user, labels, badges, setupOnly }: Props) {
  const pathname = usePathname();
  const base = `/${locale}/admin`;
  // Account security is reached from the name at the bottom; before the authenticator is set up it's the only page.
  const items = (
    setupOnly
      ? [{ href: `${base}/security`, label: labels.security, icon: <ShieldCheck aria-hidden /> }]
      : [
          { href: base, label: labels.today, icon: <LayoutDashboard aria-hidden /> },
          { href: `${base}/staff`, label: labels.staff, icon: <Users aria-hidden /> },
          { href: `${base}/attendance`, label: labels.attendance, icon: <CalendarCheck aria-hidden />, badge: badges.attendance },
          { href: `${base}/leave`, label: labels.leave, icon: <Sunrise aria-hidden />, badge: badges.leave },
          { href: `${base}/night-shifts`, label: labels.nightShifts, icon: <Moon aria-hidden /> },
          { href: `${base}/salary`, label: labels.salary, icon: <Wallet aria-hidden /> },
          { href: `${base}/holidays`, label: labels.holidays, icon: <Gift aria-hidden /> },
          { href: `${base}/documents`, label: labels.documents, icon: <FileText aria-hidden />, badge: badges.documents },
          { href: `${base}/settings`, label: labels.settings, icon: <Settings aria-hidden /> },
          { href: `${base}/test-qr`, label: labels.testQr, icon: <QrCode aria-hidden /> },
          { href: `${base}/activity`, label: labels.activity, icon: <History aria-hidden /> },
        ]
  ).map((item) => ({
    ...item,
    badge: "badge" in item && item.badge ? item.badge : undefined,
    // Today is exact; other sections stay highlighted on their sub-pages (e.g. a staff profile).
    active: item.href === base ? pathname === base : pathname === item.href || pathname.startsWith(`${item.href}/`),
  }));

  // Same page in the other language.
  const parts = pathname.split("/");
  if (isLocale(parts[1])) parts[1] = otherLocale(locale);
  const otherHref = parts.join("/");

  const [collapsed, setCollapsed] = useStoredFlag("aakruti.sidebarCollapsed");
  const menuButton = (
    <button
      type="button"
      onClick={() => setCollapsed(!collapsed)}
      aria-expanded={!collapsed}
      aria-label={collapsed ? labels.openMenu : labels.closeMenu}
      title={collapsed ? labels.openMenu : labels.closeMenu}
      className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-primary hover:bg-white/10"
    >
      <List className="size-5" aria-hidden />
    </button>
  );

  return (
    <>
      {/* Phones: compact top bar with scrollable section tabs. */}
      <header className="sticky top-0 z-30 bg-inverse text-text-inverse shadow-md md:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <span className="flex items-center gap-2">
            <LogoMark size={32} tone="gold" />
            <Wordmark tone="light" />
          </span>
          <div className="flex items-center gap-2">
            <LanguageSwitch current={locale} otherHref={otherHref} label={labels.switchLanguage} linkComponent={NextLink} tone="dark" />
            <SignOutButton label={labels.signOut} redirectTo={`/${locale}/admin/login`} iconOnly />
          </div>
        </div>
        <nav aria-label={labels.nav} className="flex gap-1.5 overflow-x-auto px-3 pb-2.5">
          {items.map((item) => (
            <NextLink
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={
                item.active
                  ? "flex shrink-0 items-center gap-2 rounded-full bg-primary/25 px-3.5 py-2 text-sm font-bold text-primary-soft no-underline [&>svg]:size-4"
                  : "flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium text-text-inverse/80 no-underline hover:bg-white/10 [&>svg]:size-4"
              }
            >
              {item.icon}
              {item.label}
              {item.badge ? (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-primary-text">
                  {item.badge}
                </span>
              ) : null}
            </NextLink>
          ))}
        </nav>
      </header>

      {/* Desktop: sidebar, folds down to icons with the menu button. */}
      <Sidebar
        className={cn(
          "hidden transition-[width] duration-200 md:sticky md:top-0 md:flex md:h-dvh md:shrink-0 md:overflow-y-auto",
          collapsed ? "md:w-[68px]" : "md:w-[220px]",
        )}
        label={labels.nav}
        items={items}
        collapsed={collapsed}
        linkComponent={NextLink}
        brand={
          collapsed ? (
            menuButton
          ) : (
            <span className="flex items-center gap-2">
              <LogoMark size={30} tone="gold" />
              <span className="min-w-0 flex-1">
                <Wordmark tone="light" subtitle={labels.company} />
              </span>
              {menuButton}
            </span>
          )
        }
        footer={
          <div className={cn("flex items-center gap-2", collapsed && "flex-col")}>
            <NextLink
              href={`${base}/security`}
              aria-label={`${user.name} · ${labels.security}`}
              title={collapsed ? user.name : undefined}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-text-inverse no-underline hover:opacity-90"
            >
              <Avatar name={user.name} size="sm" />
              {!collapsed && (
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold text-text-inverse">{user.name}</span>
                  <span className="text-xs text-text-inverse/70">{labels.role}</span>
                </div>
              )}
            </NextLink>
            <SignOutButton label={labels.signOut} redirectTo={`/${locale}/admin/login`} iconOnly />
          </div>
        }
      />

      {/* Desktop: language switch floats at the top right, level with the page title. */}
      <div className="fixed top-8 right-5 z-40 hidden md:block">
        <LanguageSwitch current={locale} otherHref={otherHref} label={labels.switchLanguage} linkComponent={NextLink} className="shadow-md" />
      </div>
    </>
  );
}
