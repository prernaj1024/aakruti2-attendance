import { NextResponse } from "next/server";
import { createLoginQr } from "@/features/staff/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/staff/:id/login-qr — one-time sign-in QR (valid 5 minutes). */
export const POST = authed<{ id: string }>({ permission: "staff.manage" }, async ({ req, principal, params }) =>
  NextResponse.json(await createLoginQr(principal.userId, params.id, clientIp(req))),
);
