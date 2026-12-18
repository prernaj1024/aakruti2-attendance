import { NextResponse } from "next/server";
import { monthSchema } from "@aakruti/core/salary";
import { todayWorkDate } from "@aakruti/server";
import { staffMonth } from "@/features/attendance/server/month";
import { authed } from "@/lib/server/http";

/** GET /api/v1/staff/:id/month?month=2026-10 — one staff member's calendar month (admin). */
export const GET = authed<{ id: string }>({ permission: "attendance.read.any" }, async ({ req, principal, params }) => {
  const month = monthSchema.parse(req.nextUrl.searchParams.get("month") ?? todayWorkDate().slice(0, 7));
  return NextResponse.json(await staffMonth(principal.userId, params.id, month));
});
