import { NextResponse } from "next/server";
import { manualEntrySchema } from "@aakruti/core/attendance";
import { manualEntry } from "@/features/attendance/server/corrections";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/attendance/manual — admin enters a day by hand, with a reason (logged). */
export const POST = authed({ permission: "attendance.correct.any" }, async ({ req, principal }) => {
  const input = manualEntrySchema.parse(await req.json());
  return NextResponse.json(await manualEntry(principal.userId, input, clientIp(req)));
});
