import { NextResponse } from "next/server";
import { today } from "@/features/attendance/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/attendance/today — my session today, shift info, this month's counts. */
export const GET = authed({ permission: "attendance.read.own" }, async ({ principal }) =>
  NextResponse.json(await today(principal.userId)),
);
