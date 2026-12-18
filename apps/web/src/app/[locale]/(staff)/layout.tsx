import { Suspense, type ReactNode } from "react";
import { StaffNav } from "@/features/staff-app/components/staff-nav";
import { NotificationFab } from "@/features/notifications/components/notification-fab";
import { unreadCount } from "@/features/notifications/server/service";
import { getPrincipal } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

/** Staff app: the page, then the bottom navigation bar. */
export default function StaffLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <StaffNavBar />
      </Suspense>
    </>
  );
}

async function StaffNavBar() {
  const [{ locale, t }, principal] = await Promise.all([getDictionary(), getPrincipal()]);
  if (!principal || !principal.roles.includes("staff")) return null;
  const unread = await unreadCount(principal.userId);
  return (
    <>
    <NotificationFab t={t} locale={locale} unread={unread} staff />
    <StaffNav
      locale={locale}
      labels={{
        nav: t.nav.main,
        home: t.nav.home,
        attendance: t.nav.attendance,
        leave: t.nav.leave,
        payslips: t.nav.payslips,
        more: t.nav.more,
      }}
    />
    </>
  );
}
