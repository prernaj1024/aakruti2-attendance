import { NextResponse } from "next/server";
import { checkRequestSchema } from "@aakruti/core/attendance";
import { checkInOrOut } from "@/features/attendance/server/service";
import { authed, clientIp } from "@/lib/server/http";

/**
 * POST /api/v1/attendance/check — scan of the kiosk QR.
 * Body: { qr, lat, lng, accuracy, deviceKey }. Checks in, or out if already in.
 * Refused unless: fresh QR from this workshop · inside the geofence · registered phone.
 */
export const POST = authed({ permission: "attendance.check.self" }, async ({ req, principal }) => {
  const body = checkRequestSchema.parse(await req.json());
  const result = await checkInOrOut(principal.userId, body, {
    userAgent: req.headers.get("user-agent"),
    ipAddress: clientIp(req),
  });
  return NextResponse.json(result);
});
