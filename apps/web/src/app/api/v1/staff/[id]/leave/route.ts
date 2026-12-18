import { NextResponse } from "next/server";
import { balanceAdjustSchema } from "@aakruti/core/leave";
import { adjustBalance, staffBalances } from "@/features/leave/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/staff/:id/leave — this person's balances. */
export const GET = authed<{ id: string }>({ permission: "leave.read.any" }, async ({ principal, params }) =>
  NextResponse.json({ balances: await staffBalances(principal.userId, params.id) }),
);

/** POST /api/v1/staff/:id/leave — { leaveTypeId, days (±), note }: change this person's balance. */
export const POST = authed<{ id: string }>({ permission: "leave.policy.manage" }, async ({ req, principal, params }) => {
  const input = balanceAdjustSchema.parse(await req.json());
  await adjustBalance(principal.userId, params.id, input, clientIp(req));
  return NextResponse.json({ balances: await staffBalances(principal.userId, params.id) });
});
