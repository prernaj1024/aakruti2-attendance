import { NextResponse } from "next/server";
import { cancelCorrection } from "@/features/attendance/server/corrections";
import { authed } from "@/lib/server/http";

/** POST /api/v1/corrections/:id/cancel — staff withdraws a pending request. */
export const POST = authed<{ id: string }>({ permission: "attendance.correct.request" }, async ({ principal, params }) => {
  await cancelCorrection(principal.userId, params.id);
  return NextResponse.json({ ok: true });
});
