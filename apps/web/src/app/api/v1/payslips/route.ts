import { NextResponse } from "next/server";
import { myPayslips } from "@/features/salary/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/payslips — my payslips (locked months only). */
export const GET = authed({ permission: "salary.read.own" }, async ({ principal }) =>
  NextResponse.json({ rows: await myPayslips(principal.userId) }),
);
