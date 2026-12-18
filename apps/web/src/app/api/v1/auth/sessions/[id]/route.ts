import { NextResponse } from "next/server";
import { can, ForbiddenError } from "@aakruti/core/rbac";
import { db } from "@aakruti/db";
import { revokeSession } from "@/features/auth/server/service";
import { authed, clientIp, errorResponse } from "@/lib/server/http";

/**
 * DELETE /api/v1/auth/sessions/:id — sign out a device.
 * Your own sessions always; anyone's with `sessions.manage`.
 */
export const DELETE = authed<{ id: string }>({}, async ({ req, principal, params }) => {
  const session = await db.session.findUnique({ where: { id: params.id }, select: { id: true, userId: true } });
  if (!session) return errorResponse(404, "not_found");
  if (session.userId !== principal.userId && !can(principal, "sessions.manage")) {
    throw new ForbiddenError("sessions.manage");
  }
  const reason = session.userId === principal.userId ? "signed_out_by_user" : "signed_out_by_admin";
  await revokeSession(session.id, reason, principal.userId, clientIp(req));
  return NextResponse.json({ ok: true });
});
