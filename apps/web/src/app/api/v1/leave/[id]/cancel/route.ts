import { NextResponse } from "next/server";
import { cancelLeave } from "@/features/leave/server/service";
import { authed } from "@/lib/server/http";

/** POST /api/v1/leave/:id/cancel — staff withdraws a pending request. */
export const POST = authed<{ id: string }>({ permission: "leave.apply.own" }, async ({ principal, params }) => {
  await cancelLeave(principal.userId, params.id);
  return NextResponse.json({ ok: true });
});
