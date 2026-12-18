import { NextResponse } from "next/server";
import { refreshSchema } from "@aakruti/core/auth";
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from "@/features/auth/server/cookies";
import { AuthError } from "@/features/auth/server/errors";
import { refresh } from "@/features/auth/server/service";
import { errorResponse, open, requestContext } from "@/lib/server/http";

/**
 * POST /api/v1/auth/refresh
 * Web: reads the refresh cookie and sets fresh cookies.
 * Mobile: body { refreshToken } → new { accessToken, refreshToken }.
 * Every call rotates the refresh token; reusing an old one revokes the session.
 */
export const POST = open(async ({ req }) => {
  const ctx = requestContext(req);
  const body = ctx.clientType === "WEB" ? {} : refreshSchema.parse(await req.json().catch(() => ({})));
  const raw = ctx.clientType === "WEB" ? req.cookies.get(REFRESH_COOKIE)?.value : body.refreshToken;
  if (!raw) return errorResponse(401, "refresh_invalid");

  try {
    const tokens = await refresh(raw, ctx);
    if (ctx.clientType === "WEB") {
      const res = NextResponse.json({ ok: true });
      setAuthCookies(res, tokens);
      return res;
    }
    return NextResponse.json({
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: tokens.accessTokenExpiresIn,
      refreshToken: tokens.refreshToken,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt.toISOString(),
    });
  } catch (err) {
    if (err instanceof AuthError && ctx.clientType === "WEB") {
      const res = errorResponse(err.status, err.code);
      clearAuthCookies(res);
      return res;
    }
    throw err;
  }
});
