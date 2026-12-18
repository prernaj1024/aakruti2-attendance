import { NextResponse } from "next/server";
import { decisionSchema } from "@aakruti/core/leave";
import { decideCorrection } from "@/features/attendance/server/corrections";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/corrections/:id/decision — { approve, note? }. Approving updates the day. */
export const POST = authed<{ id: string }>({ permission: "attendance.correct.any" }, async ({ req, principal, params }) => {
  const { approve, note } = decisionSchema.parse(await req.json());
  await decideCorrection(principal.userId, params.id, approve, note ?? "", clientIp(req));
  return NextResponse.json({ ok: true });
});
