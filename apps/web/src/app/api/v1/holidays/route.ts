import { NextResponse } from "next/server";
import { holidaySchema } from "@aakruti/core/leave";
import { todayWorkDate } from "@aakruti/server";
import { addHoliday, listHolidays } from "@/features/leave/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/holidays?year=2026 — festival holidays (everyone can see them). */
export const GET = authed({}, async ({ req, principal }) => {
  const year = /^\d{4}$/.test(req.nextUrl.searchParams.get("year") ?? "") ? req.nextUrl.searchParams.get("year")! : todayWorkDate().slice(0, 4);
  return NextResponse.json(await listHolidays(principal.userId, year));
});

/** POST /api/v1/holidays — { date, name } */
export const POST = authed({ permission: "holidays.manage" }, async ({ req, principal }) => {
  const input = holidaySchema.parse(await req.json());
  return NextResponse.json(await addHoliday(principal.userId, input, clientIp(req)), { status: 201 });
});
