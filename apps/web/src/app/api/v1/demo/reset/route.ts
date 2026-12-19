import { connection, NextResponse } from "next/server";
import { resetDemo } from "@/features/demo/server/reset";
import { serverEnv } from "@/lib/server/env";
import { errorResponse, open } from "@/lib/server/http";

export const maxDuration = 60;

/**
 * GET /api/v1/demo/reset — nightly rebuild of the public demo (Vercel Cron).
 * Needs `Authorization: Bearer <CRON_SECRET>`; 404 unless DEMO_MODE=true.
 */
export const GET = open(async ({ req }) => {
  // Without this the build prerenders the 404 and the cron never reaches the handler.
  await connection();
  if (!serverEnv.demoMode) return errorResponse(404, "not_found");
  const secret = serverEnv.cronSecret;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return errorResponse(401, "unauthenticated");
  return NextResponse.json({ ok: true, ...(await resetDemo()) });
});
