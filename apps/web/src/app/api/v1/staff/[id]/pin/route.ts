import { NextResponse } from "next/server";
import { viewPin } from "@/features/staff/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/staff/:id/pin — the current PIN (admin only; logged). */
export const GET = authed<{ id: string }>({ permission: "staff.manage" }, async ({ req, principal, params }) =>
  NextResponse.json(await viewPin(principal.userId, params.id, clientIp(req))),
);
