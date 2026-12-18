import { NextResponse } from "next/server";
import { kioskQr } from "@/features/attendance/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/kiosk/qr — the entrance tablet polls this for the current 30-second code. */
export const GET = authed({ permission: "kiosk.display" }, async ({ principal }) => {
  const res = NextResponse.json(await kioskQr(principal.userId));
  res.headers.set("Cache-Control", "no-store");
  return res;
});
