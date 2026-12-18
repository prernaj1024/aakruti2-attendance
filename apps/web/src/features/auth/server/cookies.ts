import "server-only";
import type { NextResponse } from "next/server";
import { serverEnv } from "@/lib/server/env";
import type { IssuedTokens } from "./service";

export const ACCESS_COOKIE = "aak_at";
export const REFRESH_COOKIE = "aak_rt";

const base = () => ({
  httpOnly: true,
  secure: serverEnv.isProduction,
  sameSite: "lax" as const,
  path: "/",
});

/** Web clients get both tokens as httpOnly cookies — never readable by page scripts. */
export function setAuthCookies(res: NextResponse, tokens: IssuedTokens) {
  res.cookies.set(ACCESS_COOKIE, tokens.accessToken, { ...base(), maxAge: tokens.accessTokenExpiresIn });
  res.cookies.set(REFRESH_COOKIE, tokens.refreshToken, { ...base(), expires: tokens.refreshTokenExpiresAt });
}

export function clearAuthCookies(res: NextResponse) {
  res.cookies.set(ACCESS_COOKIE, "", { ...base(), maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE, "", { ...base(), maxAge: 0 });
}
