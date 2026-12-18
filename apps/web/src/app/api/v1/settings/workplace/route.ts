import { NextResponse } from "next/server";
import { workplaceLocationSchema } from "@aakruti/core/attendance";
import { db } from "@aakruti/db";
import { authed, clientIp } from "@/lib/server/http";
import { AppError } from "@/lib/server/errors";

async function adminWorkplace(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { workplace: true } });
  if (!user.workplace) throw new AppError("not_assigned_to_workplace", 409);
  return user.workplace;
}

/** GET /api/v1/settings/workplace — workshop location and geofence. */
export const GET = authed({ permission: "settings.manage" }, async ({ principal }) => {
  const w = await adminWorkplace(principal.userId);
  return NextResponse.json({
    name: w.name,
    lat: w.latitude,
    lng: w.longitude,
    radiusMeters: w.radiusMeters,
    maxGpsAccuracyMeters: w.maxGpsAccuracyMeters,
  });
});

/** PUT /api/v1/settings/workplace — { lat, lng, radiusMeters }. */
export const PUT = authed({ permission: "settings.manage" }, async ({ req, principal }) => {
  const body = workplaceLocationSchema.parse(await req.json());
  const w = await adminWorkplace(principal.userId);
  const updated = await db.workplace.update({
    where: { id: w.id },
    data: { latitude: body.lat, longitude: body.lng, radiusMeters: body.radiusMeters },
  });
  await db.auditLog.create({
    data: {
      actorId: principal.userId,
      action: "settings.workplace_location",
      entityType: "workplace",
      entityId: w.id,
      before: { lat: w.latitude, lng: w.longitude, radiusMeters: w.radiusMeters },
      after: body,
      ipAddress: clientIp(req),
    },
  });
  return NextResponse.json({ lat: updated.latitude, lng: updated.longitude, radiusMeters: updated.radiusMeters });
});
