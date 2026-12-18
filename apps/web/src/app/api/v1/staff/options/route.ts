import { NextResponse } from "next/server";
import { staffOptions } from "@/features/staff/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/staff/options — all active staff as { id, name }, for pickers. */
export const GET = authed({ permission: "staff.read.any" }, async ({ principal }) =>
  NextResponse.json({ rows: await staffOptions(principal.userId) }),
);
