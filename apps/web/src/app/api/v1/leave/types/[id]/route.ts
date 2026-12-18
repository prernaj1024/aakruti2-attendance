import { NextResponse } from "next/server";
import { leaveTypeUpdateSchema } from "@aakruti/core/leave";
import { updateLeaveType } from "@/features/leave/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** PATCH /api/v1/leave/types/:id — allowance, carry-forward, clubbing rules, on/off. */
export const PATCH = authed<{ id: string }>({ permission: "leave.policy.manage" }, async ({ req, principal, params }) => {
  const input = leaveTypeUpdateSchema.parse(await req.json());
  return NextResponse.json(await updateLeaveType(principal.userId, params.id, input, clientIp(req)));
});
