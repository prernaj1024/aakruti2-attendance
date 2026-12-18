import { NextResponse } from "next/server";
import { totpStatus } from "@/features/auth/server/totp-service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/auth/totp — is my authenticator on, and how many backup codes are left. */
export const GET = authed({}, async ({ principal }) => NextResponse.json(await totpStatus(principal.userId)));
