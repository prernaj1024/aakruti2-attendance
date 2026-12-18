import { NextResponse } from "next/server";
import { monthSchema } from "@aakruti/core/salary";
import { salaryRun } from "@/features/salary/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/salary?month=2026-10 — the month's salary sheet (live while open, frozen once locked). */
export const GET = authed({ permission: "salary.read.any" }, async ({ req, principal }) => {
  const month = monthSchema.parse(req.nextUrl.searchParams.get("month"));
  return NextResponse.json(await salaryRun(principal.userId, month));
});
