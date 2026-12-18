import { NextResponse } from "next/server";
import type { MeResponse } from "@aakruti/core/auth";
import { db } from "@aakruti/db";
import { z } from "zod";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/auth/me — who am I, my roles and permissions (for showing/hiding UI). */
export const GET = authed({}, async ({ principal }) => {
  const [user, session] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: principal.userId },
      select: { id: true, name: true, phone: true, email: true, locale: true },
    }),
    db.session.findUniqueOrThrow({ where: { id: principal.sessionId }, select: { id: true, clientType: true } }),
  ]);

  const body: MeResponse = {
    user: { ...user, locale: user.locale === "hi" ? "hi" : "en" },
    roles: principal.roles,
    permissions: [...principal.permissions].sort(),
    session,
    mfaSetupRequired: principal.mfaSetupRequired,
  };
  return NextResponse.json(body);
});

const profileSchema = z.object({ name: z.string().trim().min(2, "invalid_name").max(80, "invalid_name") });

/** PATCH /api/v1/auth/me — { name }: change your own display name (shown in the sidebar). */
export const PATCH = authed({}, async ({ req, principal }) => {
  const { name } = profileSchema.parse(await req.json());
  const before = await db.user.findUniqueOrThrow({ where: { id: principal.userId }, select: { name: true } });
  await db.user.update({ where: { id: principal.userId }, data: { name } });
  await db.auditLog.create({
    data: { actorId: principal.userId, action: "profile.update", entityType: "user", entityId: principal.userId, before, after: { name }, ipAddress: clientIp(req) },
  });
  return NextResponse.json({ name });
});
