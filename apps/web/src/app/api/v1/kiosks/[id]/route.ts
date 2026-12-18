import { NextResponse } from "next/server";
import { removeKiosk, resetKiosk } from "@/features/settings/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/kiosks/:id — new password (shown once); the screen is signed out. */
export const POST = authed<{ id: string }>({ permission: "settings.manage" }, async ({ req, principal, params }) =>
  NextResponse.json(await resetKiosk(principal.userId, params.id, clientIp(req))),
);

/** DELETE /api/v1/kiosks/:id — remove the screen's login. */
export const DELETE = authed<{ id: string }>({ permission: "settings.manage" }, async ({ req, principal, params }) => {
  await removeKiosk(principal.userId, params.id, clientIp(req));
  return NextResponse.json({ ok: true });
});
