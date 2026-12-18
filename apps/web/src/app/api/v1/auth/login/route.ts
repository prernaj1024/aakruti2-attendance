import { NextResponse } from "next/server";
import { loginSchema } from "@aakruti/core/auth";
import { setAuthCookies } from "@/features/auth/server/cookies";
import { login } from "@/features/auth/server/service";
import { open, requestContext } from "@/lib/server/http";

/**
 * POST /api/v1/auth/login
 * Body: { kind: "staff", phone, pin } | { kind: "admin", email, password, totpCode? }
 * Web: tokens are set as httpOnly cookies. Mobile (`X-Client: mobile`): tokens in the body.
 */
export const POST = open(async ({ req }) => {
  const input = loginSchema.parse(await req.json());
  const ctx = requestContext(req);
  const tokens = await login(input, ctx);

  if (ctx.clientType === "WEB") {
    const res = NextResponse.json({ ok: true, sessionId: tokens.sessionId });
    setAuthCookies(res, tokens);
    return res;
  }

  return NextResponse.json({
    accessToken: tokens.accessToken,
    accessTokenExpiresIn: tokens.accessTokenExpiresIn,
    refreshToken: tokens.refreshToken,
    refreshTokenExpiresAt: tokens.refreshTokenExpiresAt.toISOString(),
    sessionId: tokens.sessionId,
  });
});
