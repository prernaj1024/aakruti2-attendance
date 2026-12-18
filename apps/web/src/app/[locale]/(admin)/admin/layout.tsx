import { Suspense, type ReactNode } from "react";
import { db } from "@aakruti/db";
import { AdminNav } from "@/features/admin/components/admin-nav";
import { NotificationFab } from "@/features/notifications/components/notification-fab";
import { getPrincipal } from "@/lib/auth";
import { getDictionary } from "@/lib/i18n";

/** Admin area: sidebar on desktop (stacks on top on phones), page on the right. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <Suspense fallback={<div className="h-[104px] w-full bg-inverse md:h-dvh md:w-[220px] md:shrink-0" />}>
        <AdminChrome />
      </Suspense>
      {/* Room on the right for the floating language switch. */}
      <div className="min-w-0 flex-1 md:pr-14">{children}</div>
    </div>
  );
}

async function AdminChrome() {
  const [{ locale, t }, principal] = await Promise.all([getDictionary(), getPrincipal()]);
  // Not signed in: the page itself redirects to the login screen.
  if (!principal) return null;
  const user = await db.user.findUniqueOrThrow({ where: { id: principal.userId }, select: { name: true, workplaceId: true } });
  const wp = user.workplaceId ?? "";
  const [corrections, leave, notifications, documents] = await Promise.all([
    db.correctionRequest.count({ where: { workplaceId: wp, status: "PENDING" } }),
    db.leaveRequest.count({ where: { workplaceId: wp, status: "PENDING" } }),
    db.notification.count({ where: { userId: principal.userId, readAt: null } }),
    db.document.count({ where: { status: "PENDING", user: { workplaceId: wp } } }),
  ]);

  return (
    <>
    {!principal.mfaSetupRequired && <NotificationFab t={t} locale={locale} unread={notifications} />}
    <AdminNav
      locale={locale}
      user={user}
      badges={{ attendance: corrections, leave, documents }}
      setupOnly={principal.mfaSetupRequired}
      labels={{
        nav: t.nav.admin,
        today: t.nav.today,
        staff: t.nav.staff,
        attendance: t.nav.attendance,
        leave: t.nav.leave,
        nightShifts: t.nav.nightShifts,
        salary: t.nav.salary,
        holidays: t.nav.holidays,
        documents: t.nav.documents,
        testQr: t.testQr.nav,
        settings: t.nav.settings,
        activity: t.nav.activity,
        security: t.adminHome.security,
        company: t.app.company.toUpperCase(),
        role: t.nav.admin,
        signOut: t.auth.signOut,
        switchLanguage: t.common.switchLanguage,
        openMenu: t.nav.openMenu,
        closeMenu: t.nav.closeMenu,
      }}
    />
    </>
  );
}
