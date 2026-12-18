import { NextResponse } from "next/server";
import { totpDisableSchema } from "@aakruti/core/auth";
import { disableTotp } from "@/features/auth/server/totp-service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/auth/totp/disable — { password, code }. */
export const POST = authed({}, async ({ req, principal }) => {
  const { password, code } = totpDisableSchema.parse(await req.json());
  await disableTotp(principal.userId, password, code, clientIp(req));
  return NextResponse.json({ ok: true });
});
