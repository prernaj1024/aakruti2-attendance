import { NextResponse } from "next/server";
import { deleteAdjustment } from "@/features/salary/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** DELETE /api/v1/salary/adjustments/:id (open months only) */
export const DELETE = authed<{ id: string }>({ permission: "salary.run" }, async ({ req, principal, params }) => {
  await deleteAdjustment(principal.userId, params.id, clientIp(req));
  return NextResponse.json({ ok: true });
});
