import { NextResponse } from "next/server";
import { bulkAdjustmentSchema, monthSchema } from "@aakruti/core/salary";
import { addAdjustments } from "@/features/salary/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/salary/:month/adjustments/bulk — { userIds, amountRupees (±), note }: same line for each person. */
export const POST = authed<{ month: string }>({ permission: "salary.run" }, async ({ req, principal, params }) => {
  const month = monthSchema.parse(params.month);
  const input = bulkAdjustmentSchema.parse(await req.json());
  return NextResponse.json(await addAdjustments(principal.userId, month, input, clientIp(req)), { status: 201 });
});
