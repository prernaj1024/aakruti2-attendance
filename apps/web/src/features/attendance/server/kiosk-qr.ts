import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/server/env";

/**
 * Rotating kiosk QR codes. Nothing is stored: each code is
 *   AAK1.<workplaceId>.<window>.<signature>
 * where window = 30-second slot and the signature is an HMAC only the server
 * can make. A photo of the screen stops working within a minute.
 */
export const QR_PERIOD_SECONDS = 30;
const PREFIX = "AAK1";

export function currentWindow(now = Date.now()): number {
  return Math.floor(now / (QR_PERIOD_SECONDS * 1000));
}

function sign(workplaceId: string, window: number): string {
  const key = createHmac("sha256", serverEnv.authSecret).update(`kiosk-qr:${workplaceId}`).digest();
  return createHmac("sha256", key).update(`${workplaceId}.${window}`).digest("base64url").slice(0, 24);
}

export function kioskPayload(workplaceId: string, now = Date.now()) {
  const window = currentWindow(now);
  const msIntoWindow = now % (QR_PERIOD_SECONDS * 1000);
  return {
    payload: `${PREFIX}.${workplaceId}.${window}.${sign(workplaceId, window)}`,
    expiresInSeconds: Math.ceil((QR_PERIOD_SECONDS * 1000 - msIntoWindow) / 1000),
  };
}

export type QrCheck = { ok: true; workplaceId: string; window: number } | { ok: false; reason: "invalid_qr" | "qr_expired" };

/** Valid for the current and the previous slot (30–60 s), to allow for slow phones. */
export function verifyKioskPayload(payload: string, now = Date.now()): QrCheck {
  const parts = payload.trim().split(".");
  if (parts.length !== 4 || parts[0] !== PREFIX) return { ok: false, reason: "invalid_qr" };
  const [, workplaceId, windowRaw, signature] = parts as [string, string, string, string];
  const window = Number(windowRaw);
  if (!Number.isInteger(window) || !/^[0-9a-f-]{36}$/.test(workplaceId)) return { ok: false, reason: "invalid_qr" };

  const expected = Buffer.from(sign(workplaceId, window));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "invalid_qr" };

  const current = currentWindow(now);
  if (window > current || window < current - 1) return { ok: false, reason: "qr_expired" };
  return { ok: true, workplaceId, window };
}
