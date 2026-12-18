import { NextResponse } from "next/server";
import { scheduleUpdateSchema } from "@aakruti/core/attendance";
import { currentSchedule, updateSchedule } from "@/features/settings/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/settings/schedule — shift rules in force today. */
export const GET = authed({ permission: "settings.manage" }, async ({ principal }) => NextResponse.json(await currentSchedule(principal.userId)));

/** PUT /api/v1/settings/schedule — new rules from today on (past days keep their rules). */
export const PUT = authed({ permission: "settings.manage" }, async ({ req, principal }) => {
  const input = scheduleUpdateSchema.parse(await req.json());
  return NextResponse.json(await updateSchedule(principal.userId, input, clientIp(req)));
});
