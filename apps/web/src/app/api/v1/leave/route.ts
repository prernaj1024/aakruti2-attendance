import { NextResponse } from "next/server";
import { leaveApplySchema } from "@aakruti/core/leave";
import { applyLeave, listLeave } from "@/features/leave/server/service";
import { authed } from "@/lib/server/http";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

/** GET /api/v1/leave?status=PENDING&page= — admin list of requests. */
export const GET = authed({ permission: "leave.read.any" }, async ({ req, principal }) => {
  const sp = req.nextUrl.searchParams;
  const status = STATUSES.find((s) => s === sp.get("status")) ?? "PENDING";
  return NextResponse.json(await listLeave(principal.userId, { status, page: Number(sp.get("page") ?? 1) || 1 }));
});

/** POST /api/v1/leave — staff applies: { leaveTypeId, startDate, endDate, halfDay?, reason? }. */
export const POST = authed({ permission: "leave.apply.own" }, async ({ req, principal }) => {
  const input = leaveApplySchema.parse(await req.json());
  return NextResponse.json(await applyLeave(principal.userId, input), { status: 201 });
});
