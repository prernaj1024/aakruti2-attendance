import { NextResponse } from "next/server";
import { z } from "zod";
import { setDeviceStatus } from "@/features/staff/server/service";
import { authed, clientIp } from "@/lib/server/http";

const bodySchema = z.object({ action: z.enum(["approve", "revoke"]) });

/** POST /api/v1/devices/:id — { action: "approve" | "revoke" } a staff member's phone. */
export const POST = authed<{ id: string }>({ permission: "devices.approve" }, async ({ req, principal, params }) => {
  const { action } = bodySchema.parse(await req.json());
  await setDeviceStatus(principal.userId, params.id, action === "approve", clientIp(req));
  return NextResponse.json({ ok: true });
});
