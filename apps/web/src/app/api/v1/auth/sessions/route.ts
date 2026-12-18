import { NextResponse } from "next/server";
import { db } from "@aakruti/db";
import { authed } from "@/lib/server/http";

/** GET /api/v1/auth/sessions — my signed-in devices. */
export const GET = authed({}, async ({ principal }) => {
  const sessions = await db.session.findMany({
    where: { userId: principal.userId, revokedAt: null, expiresAt: { gt: new Date() } },
    select: { id: true, clientType: true, userAgent: true, ipAddress: true, createdAt: true, lastSeenAt: true },
    orderBy: { lastSeenAt: "desc" },
  });
  return NextResponse.json({
    sessions: sessions.map((s) => ({ ...s, current: s.id === principal.sessionId })),
  });
});
