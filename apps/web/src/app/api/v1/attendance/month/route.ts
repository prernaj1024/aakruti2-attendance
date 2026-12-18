import { NextResponse } from "next/server";
import { monthSchema } from "@aakruti/core/salary";
import { todayWorkDate } from "@aakruti/server";
import { monthCalendar } from "@/features/attendance/server/month";
import { authed } from "@/lib/server/http";

/** GET /api/v1/attendance/month?month=2026-10 — the signed-in staff member's calendar. */
export const GET = authed({ permission: "attendance.read.own" }, async ({ req, principal }) => {
  const month = monthSchema.parse(req.nextUrl.searchParams.get("month") ?? todayWorkDate().slice(0, 7));
  return NextResponse.json(await monthCalendar(principal.userId, month));
});
