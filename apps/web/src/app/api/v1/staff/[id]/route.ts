import { NextResponse } from "next/server";
import { updateStaffSchema } from "@aakruti/core/staff";
import { getStaff, updateStaff } from "@/features/staff/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/staff/:id — profile, phones, recent attendance. */
export const GET = authed<{ id: string }>({ permission: "staff.read.any" }, async ({ principal, params }) =>
  NextResponse.json(await getStaff(principal.userId, params.id)),
);

/** PATCH /api/v1/staff/:id — { name?, phone?, designation?, joinedOn? } */
export const PATCH = authed<{ id: string }>({ permission: "staff.manage" }, async ({ req, principal, params }) => {
  const input = updateStaffSchema.parse(await req.json());
  await updateStaff(principal.userId, params.id, input, clientIp(req));
  return NextResponse.json(await getStaff(principal.userId, params.id));
});
