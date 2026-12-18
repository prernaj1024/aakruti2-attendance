import { NextResponse } from "next/server";
import { createStaffSchema } from "@aakruti/core/staff";
import { createStaff, listStaff } from "@/features/staff/server/service";
import { authed, clientIp } from "@/lib/server/http";

const STATUSES = ["all", "active", "inactive", "pending_phone"] as const;

/** GET /api/v1/staff?q=&page=&status= — staff list, searched and paged on the server. */
export const GET = authed({ permission: "staff.read.any" }, async ({ req, principal }) => {
  const sp = req.nextUrl.searchParams;
  const status = STATUSES.find((s) => s === sp.get("status")) ?? "all";
  return NextResponse.json(
    await listStaff(principal.userId, { q: (sp.get("q") ?? "").slice(0, 100), page: Number(sp.get("page") ?? 1) || 1, status }),
  );
});

/** POST /api/v1/staff — { name, phone, designation?, joinedOn? } → { id, pin } (PIN shown once). */
export const POST = authed({ permission: "staff.manage" }, async ({ req, principal }) => {
  const input = createStaffSchema.parse(await req.json());
  return NextResponse.json(await createStaff(principal.userId, input, clientIp(req)), { status: 201 });
});
