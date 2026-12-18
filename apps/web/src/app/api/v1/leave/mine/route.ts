import { NextResponse } from "next/server";
import { myLeave } from "@/features/leave/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/leave/mine — balances, my requests, upcoming holidays. */
export const GET = authed({ permission: "leave.read.own" }, async ({ principal }) => NextResponse.json(await myLeave(principal.userId)));
