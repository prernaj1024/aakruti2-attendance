import { NextResponse } from "next/server";
import { deleteHoliday } from "@/features/leave/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** DELETE /api/v1/holidays/:id */
export const DELETE = authed<{ id: string }>({ permission: "holidays.manage" }, async ({ req, principal, params }) => {
  await deleteHoliday(principal.userId, params.id, clientIp(req));
  return NextResponse.json({ ok: true });
});
