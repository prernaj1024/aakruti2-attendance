import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@aakruti/i18n";
import { ACCESS_COOKIE, clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from "@/features/auth/server/cookies";
import { refresh } from "@/features/auth/server/service";
import { verifyAccessToken } from "@/features/auth/server/tokens";
import { clientIp } from "@/lib/server/http";

/**
 * Runs before page requests. Only optimistic work happens here:
 * 1. add the language prefix (/ → /en),
 * 2. silently renew an expired access token from the refresh cookie, so pages
 *    rendered on the server see a valid session.
 * Real authorisation is enforced in the services and route handlers.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1];

  if (!isLocale(first)) {
    const saved = request.cookies.get("aakruti_locale")?.value;
    const locale = isLocale(saved) ? saved : defaultLocale;
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  return renewSession(request, first);
}

/** Staff app sections (sign-in required). */
const STAFF_PATHS = ["/home", "/check", "/attendance", "/leave", "/payslips", "/documents", "/notifications", "/more"];

/** Pages that need a signed-in user, and where to send visitors who aren't. */
function loginPathFor(pathname: string, locale: string): string | null {
  const rest = pathname.slice(locale.length + 1) || "/";
  if (rest === "/admin/login") return null;
  if (rest === "/admin" || rest.startsWith("/admin/")) return `/${locale}/admin/login`;
  for (const staffPath of STAFF_PATHS) {
    if (rest === staffPath || rest.startsWith(`${staffPath}/`)) return `/${locale}/login`;
  }
  if (rest === "/kiosk" || rest.startsWith("/kiosk/")) return `/${locale}/admin/login`;
  return null;
}

async function renewSession(request: NextRequest, locale: string) {
  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  const loginPath = loginPathFor(request.nextUrl.pathname, locale);

  if (await verifyAccessToken(access)) return NextResponse.next();
  if (!refreshToken) {
    return loginPath ? NextResponse.redirect(new URL(loginPath, request.url)) : NextResponse.next();
  }

  try {
    const tokens = await refresh(refreshToken, {
      ipAddress: clientIp(request),
      userAgent: request.headers.get("user-agent"),
      clientType: "WEB",
    });
    // Pass the new access token to this render, and store both for the browser.
    const headers = new Headers(request.headers);
    request.cookies.set(ACCESS_COOKIE, tokens.accessToken);
    request.cookies.set(REFRESH_COOKIE, tokens.refreshToken);
    headers.set("cookie", request.cookies.toString());
    const res = NextResponse.next({ request: { headers } });
    setAuthCookies(res, tokens);
    return res;
  } catch {
    const res = loginPath ? NextResponse.redirect(new URL(loginPath, request.url)) : NextResponse.next();
    clearAuthCookies(res);
    return res;
  }
}

export const config = {
  // Pages only: skip the API, Next internals and files with an extension.
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
