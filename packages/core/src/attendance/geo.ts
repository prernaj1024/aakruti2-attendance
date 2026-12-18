const EARTH_RADIUS_M = 6_371_000;

export type GeoPoint = { lat: number; lng: number };

/** Great-circle distance in metres (haversine). */
export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type GeofenceResult =
  | { ok: true; distance: number; weak: boolean }
  | { ok: false; reason: "outside" | "inaccurate" | "no_location_set"; distance?: number };

/**
 * Is the phone inside the workshop circle?
 * - Accuracy worse than `maxAccuracy` → refused ("get a better GPS fix").
 * - Inside the radius → ok. `weak` marks a reading that is only inside thanks
 *   to its error margin, so the admin can review it.
 */
export function checkGeofence(
  phone: GeoPoint & { accuracy: number },
  workplace: { lat: number | null; lng: number | null; radius: number; maxAccuracy: number },
): GeofenceResult {
  if (workplace.lat === null || workplace.lng === null) return { ok: false, reason: "no_location_set" };
  if (!(phone.accuracy > 0) || phone.accuracy > workplace.maxAccuracy) return { ok: false, reason: "inaccurate" };
  const distance = distanceMeters(phone, { lat: workplace.lat, lng: workplace.lng });
  if (distance > workplace.radius) return { ok: false, reason: "outside", distance };
  return { ok: true, distance, weak: distance + phone.accuracy > workplace.radius };
}
