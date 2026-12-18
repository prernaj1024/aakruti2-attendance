import { NextResponse } from "next/server";
import { revokeLeave } from "@/features/leave/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/leave/:id/revoke — cancel an approved leave; the balance is given back. */
export const POST = authed<{ id: string }>({ permission: "leave.approve.any" }, async ({ req, principal, params }) => {
  await revokeLeave(principal.userId, params.id, clientIp(req));
  return NextResponse.json({ ok: true });
});
