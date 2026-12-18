import { NextResponse } from "next/server";
import { clearAuthCookies } from "@/features/auth/server/cookies";
import { revokeSession } from "@/features/auth/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/auth/logout — ends the current session on this device. */
export const POST = authed({}, async ({ req, principal }) => {
  await revokeSession(principal.sessionId, "logout", principal.userId, clientIp(req));
  const res = NextResponse.json({ ok: true });
  clearAuthCookies(res);
  return res;
});
