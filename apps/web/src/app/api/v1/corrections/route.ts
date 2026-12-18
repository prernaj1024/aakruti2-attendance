import { NextResponse } from "next/server";
import { correctionRequestSchema } from "@aakruti/core/attendance";
import { listCorrections, requestCorrection } from "@/features/attendance/server/corrections";
import { authed } from "@/lib/server/http";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

/** GET /api/v1/corrections?status=PENDING&page= — admin review list. */
export const GET = authed({ permission: "attendance.correct.any" }, async ({ req, principal }) => {
  const sp = req.nextUrl.searchParams;
  const status = STATUSES.find((s) => s === sp.get("status")) ?? "PENDING";
  return NextResponse.json(await listCorrections(principal.userId, { status, page: Number(sp.get("page") ?? 1) || 1 }));
});

/** POST /api/v1/corrections — staff asks to fix a day: { workDate, checkIn?, checkOut?, reason }. */
export const POST = authed({ permission: "attendance.correct.request" }, async ({ req, principal }) => {
  const input = correctionRequestSchema.parse(await req.json());
  return NextResponse.json(await requestCorrection(principal.userId, input), { status: 201 });
});
