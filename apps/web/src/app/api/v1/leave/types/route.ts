import { NextResponse } from "next/server";
import { leaveTypes, typeView } from "@/features/leave/server/service";
import { workplaceIdOf } from "@/lib/server/context";
import { authed } from "@/lib/server/http";

/** GET /api/v1/leave/types — every leave type, including switched-off ones. */
export const GET = authed({ permission: "leave.read.any" }, async ({ principal }) => {
  const types = await leaveTypes(await workplaceIdOf(principal.userId), true);
  return NextResponse.json({ rows: types.map(typeView) });
});
