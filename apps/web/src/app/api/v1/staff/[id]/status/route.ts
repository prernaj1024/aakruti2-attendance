import { NextResponse } from "next/server";
import { z } from "zod";
import { setStaffStatus } from "@/features/staff/server/service";
import { authed, clientIp } from "@/lib/server/http";

const bodySchema = z.object({ active: z.boolean() });

/** POST /api/v1/staff/:id/status — { active } deactivate (signs out everywhere) or reactivate. */
export const POST = authed<{ id: string }>({ permission: "staff.manage" }, async ({ req, principal, params }) => {
  const { active } = bodySchema.parse(await req.json());
  await setStaffStatus(principal.userId, params.id, active, clientIp(req));
  return NextResponse.json({ ok: true });
});
