import { NextResponse } from "next/server";
import { monthSchema } from "@aakruti/core/salary";
import { lockMonth, salaryRun } from "@/features/salary/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/salary/:month/lock — freeze the month and publish payslips. */
export const POST = authed<{ month: string }>({ permission: "salary.lock" }, async ({ req, principal, params }) => {
  const month = monthSchema.parse(params.month);
  await lockMonth(principal.userId, month, clientIp(req));
  return NextResponse.json(await salaryRun(principal.userId, month));
});
