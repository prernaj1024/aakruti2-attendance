import { NextResponse } from "next/server";
import { resetPin } from "@/features/staff/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/staff/:id/reset-pin → { id, pin } — new PIN shown once; signs them out everywhere. */
export const POST = authed<{ id: string }>({ permission: "staff.manage" }, async ({ req, principal, params }) =>
  NextResponse.json(await resetPin(principal.userId, params.id, clientIp(req))),
);
