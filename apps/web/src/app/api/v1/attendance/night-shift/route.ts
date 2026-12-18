import { NextResponse } from "next/server";
import { nightShiftToggleSchema } from "@aakruti/core/attendance";
import { toggleNightShift } from "@/features/attendance/server/service";
import { authed } from "@/lib/server/http";

/** POST /api/v1/attendance/night-shift — { on } "Working tonight?" (before 6:20 pm). */
export const POST = authed({ permission: "nightshift.toggle.own" }, async ({ req, principal }) => {
  const { on } = nightShiftToggleSchema.parse(await req.json());
  return NextResponse.json({ session: await toggleNightShift(principal.userId, on) });
});
