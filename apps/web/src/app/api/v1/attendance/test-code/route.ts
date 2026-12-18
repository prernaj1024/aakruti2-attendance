import { NextResponse } from "next/server";
import { testCodeForStaff } from "@/features/attendance/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/attendance/test-code — the current check-in code, only while the admin has test mode on. */
export const GET = authed({ permission: "attendance.check.self" }, async ({ principal }) => {
  const res = NextResponse.json(await testCodeForStaff(principal.userId));
  res.headers.set("Cache-Control", "no-store");
  return res;
});
