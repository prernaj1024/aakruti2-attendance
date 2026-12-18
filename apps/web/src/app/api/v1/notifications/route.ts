import { NextResponse } from "next/server";
import { z } from "zod";
import { listNotifications, markRead } from "@/features/notifications/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/notifications — latest 50 and the unread count. */
export const GET = authed({}, async ({ principal }) => NextResponse.json(await listNotifications(principal.userId)));

/** POST /api/v1/notifications — { id? }: mark one, or all, as read. */
export const POST = authed({}, async ({ req, principal }) => {
  const { id } = z.object({ id: z.uuid().optional() }).parse(await req.json().catch(() => ({})));
  await markRead(principal.userId, id);
  return NextResponse.json(await listNotifications(principal.userId));
});
