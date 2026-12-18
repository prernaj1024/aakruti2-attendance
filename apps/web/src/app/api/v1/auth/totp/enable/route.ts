import { NextResponse } from "next/server";
import { totpEnableSchema } from "@aakruti/core/auth";
import { enableTotp } from "@/features/auth/server/totp-service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/auth/totp/enable — { code } from the app. Returns backup codes once. */
export const POST = authed({}, async ({ req, principal }) => {
  const { code } = totpEnableSchema.parse(await req.json());
  return NextResponse.json(await enableTotp(principal.userId, code, clientIp(req)));
});
