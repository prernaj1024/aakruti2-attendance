import { NextResponse } from "next/server";
import { adjustmentSchema, monthSchema } from "@aakruti/core/salary";
import { addAdjustment } from "@/features/salary/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/salary/:month/adjustments — { userId, amountRupees (±), note } */
export const POST = authed<{ month: string }>({ permission: "salary.run" }, async ({ req, principal, params }) => {
  const month = monthSchema.parse(params.month);
  const input = adjustmentSchema.parse(await req.json());
  return NextResponse.json(await addAdjustment(principal.userId, month, input, clientIp(req)), { status: 201 });
});
