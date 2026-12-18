import { NextResponse } from "next/server";
import { DATE_RE } from "@aakruti/core/calendar";
import { todayWorkDate } from "@aakruti/server";
import { monthGrid, weekGrid } from "@/features/attendance/server/month";
import { authed } from "@/lib/server/http";

/**
 * GET /api/v1/attendance/grid?start=YYYY-MM-DD&page=&q= — admin week view (the week containing `start`),
 * or ?month=YYYY-MM for the whole month.
 */
export const GET = authed({ permission: "attendance.read.any" }, async ({ req, principal }) => {
  const sp = req.nextUrl.searchParams;
  const params = { page: Number(sp.get("page") ?? 1) || 1, q: (sp.get("q") ?? "").slice(0, 100) };
  const month = sp.get("month") ?? "";
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json(await monthGrid(principal.userId, { ...params, month }));
  const start = DATE_RE.test(sp.get("start") ?? "") ? sp.get("start")! : todayWorkDate();
  return NextResponse.json(await weekGrid(principal.userId, { ...params, start }));
});
