import { NextResponse } from "next/server";
import { myCorrections } from "@/features/attendance/server/corrections";
import { authed } from "@/lib/server/http";

/** GET /api/v1/corrections/mine — the signed-in staff member's requests. */
export const GET = authed({ permission: "attendance.correct.request" }, async ({ principal }) =>
  NextResponse.json({ rows: await myCorrections(principal.userId) }),
);
