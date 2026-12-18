import { NextResponse } from "next/server";
import { kioskCreateSchema } from "@aakruti/core/settings";
import { createKiosk, listKiosks } from "@/features/settings/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/kiosks — entrance screens. */
export const GET = authed({ permission: "settings.manage" }, async ({ principal }) => NextResponse.json({ rows: await listKiosks(principal.userId) }));

/** POST /api/v1/kiosks — { name } → login email + password, shown once. */
export const POST = authed({ permission: "settings.manage" }, async ({ req, principal }) => {
  const { name } = kioskCreateSchema.parse(await req.json());
  return NextResponse.json(await createKiosk(principal.userId, name, clientIp(req)), { status: 201 });
});
