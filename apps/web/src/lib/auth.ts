import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Principal } from "@aakruti/core/rbac";
import { db } from "@aakruti/db";
import { ACCESS_COOKIE } from "@/features/auth/server/cookies";
import { principalFromAccessToken } from "@/features/auth/server/principal";
import { getLocale } from "./i18n";

/**
 * Data Access Layer for pages: the signed-in user, read from the session cookie.
 * Reads the request, so callers must sit inside <Suspense>.
 */
export async function getPrincipal(): Promise<Principal | null> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  return principalFromAccessToken(token);
}

export type CurrentUser = Principal & { name: string; email: string | null; phone: string | null };

async function withProfile(principal: Principal): Promise<CurrentUser> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: principal.userId },
    select: { name: true, email: true, phone: true },
  });
  return { ...principal, ...user };
}

/** Staff pages: signed-in user with the staff role, else to the staff login. */
export async function requireStaff(): Promise<CurrentUser> {
  const locale = await getLocale();
  const principal = await getPrincipal();
  if (!principal || !principal.roles.includes("staff")) redirect(`/${locale}/login`);
  return withProfile(principal);
}

/** Kiosk screen: the entrance tablet's account, else to the sign-in page. */
export async function requireKiosk(): Promise<CurrentUser> {
  const locale = await getLocale();
  const principal = await getPrincipal();
  if (!principal || !principal.roles.includes("kiosk")) redirect(`/${locale}/admin/login`);
  return withProfile(principal);
}

/**
 * Admin pages: signed-in admin, else to the admin login. Admins without an
 * authenticator are sent to set one up (unless this IS the setup page).
 */
export async function requireAdmin(options: { allowMfaSetup?: boolean } = {}): Promise<CurrentUser> {
  const locale = await getLocale();
  const principal = await getPrincipal();
  if (!principal || !principal.roles.includes("admin")) redirect(`/${locale}/admin/login`);
  if (principal.mfaSetupRequired && !options.allowMfaSetup) redirect(`/${locale}/admin/security`);
  return withProfile(principal);
}
