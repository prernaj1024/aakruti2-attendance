import { NextResponse } from "next/server";
import { z } from "zod";
import { markNightShift } from "@/features/attendance/server/service";
import { authed } from "@/lib/server/http";

const bodySchema = z.object({ userIds: z.array(z.string().uuid()).min(1).max(500).nullable() });

/** POST /api/v1/attendance/night-shift/mark — { userIds } or { userIds: null } for everyone, tonight. */
export const POST = authed({ permission: "nightshift.mark.any" }, async ({ req, principal }) => {
  const { userIds } = bodySchema.parse(await req.json());
  return NextResponse.json(await markNightShift(principal.userId, userIds));
});
