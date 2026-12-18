import { NextResponse } from "next/server";
import { z } from "zod";
import { setTestMode, testQr } from "@/features/attendance/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/test-qr — the live check-in QR for testing (only while test mode is on). */
export const GET = authed({ permission: "settings.manage" }, async ({ principal }) => {
  const res = NextResponse.json(await testQr(principal.userId));
  res.headers.set("Cache-Control", "no-store");
  return res;
});

/** POST /api/v1/test-qr — { on }: switch test mode on or off. */
export const POST = authed({ permission: "settings.manage" }, async ({ req, principal }) => {
  const { on } = z.object({ on: z.boolean() }).parse(await req.json());
  return NextResponse.json(await setTestMode(principal.userId, on, clientIp(req)));
});
