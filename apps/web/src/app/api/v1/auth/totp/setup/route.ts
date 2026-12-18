import { NextResponse } from "next/server";
import { startTotpSetup } from "@/features/auth/server/totp-service";
import { authed } from "@/lib/server/http";

/** POST /api/v1/auth/totp/setup — new secret + QR code to scan (not active until /enable). */
export const POST = authed({}, async ({ principal }) => NextResponse.json(await startTotpSetup(principal.userId)));
