import { NextResponse } from "next/server";
import { monthSchema } from "@aakruti/core/salary";
import { todayWorkDate } from "@aakruti/server";
import { nightReport } from "@/features/attendance/server/corrections";
import { authed } from "@/lib/server/http";

/** GET /api/v1/night-shifts?month= — every night shift of the month with its pay. */
export const GET = authed({ permission: "nightshift.mark.any" }, async ({ req, principal }) => {
  const month = monthSchema.parse(req.nextUrl.searchParams.get("month") ?? todayWorkDate().slice(0, 7));
  return NextResponse.json(await nightReport(principal.userId, month));
});
