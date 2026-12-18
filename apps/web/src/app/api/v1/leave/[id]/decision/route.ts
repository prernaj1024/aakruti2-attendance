import { NextResponse } from "next/server";
import { decisionSchema } from "@aakruti/core/leave";
import { decideLeave } from "@/features/leave/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/leave/:id/decision — { approve, note? }. Days beyond the balance become unpaid. */
export const POST = authed<{ id: string }>({ permission: "leave.approve.any" }, async ({ req, principal, params }) => {
  const { approve, note } = decisionSchema.parse(await req.json());
  await decideLeave(principal.userId, params.id, approve, note ?? "", clientIp(req));
  return NextResponse.json({ ok: true });
});
