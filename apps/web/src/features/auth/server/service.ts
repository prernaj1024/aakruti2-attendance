import "server-only";
import { hash, verify } from "@node-rs/argon2";
import { AUTH_TTL, type LoginInput } from "@aakruti/core/auth";
import { db, type ClientType } from "@aakruti/db";
import { AuthError } from "./errors";
import { assertNotLocked, recordAttempt } from "./rate-limit";
import { hashToken, newRefreshToken, signAccessToken } from "./tokens";
import { checkSecondFactor } from "./totp-service";

export type RequestContext = {
  ipAddress: string | null;
  userAgent: string | null;
  clientType: ClientType;
};

export type IssuedTokens = {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  sessionId: string;
  userId: string;
};

// Verified against when the account does not exist, so response time
// does not reveal whether a phone number or email is registered.
const dummyHash = hash("not-a-real-password-just-for-timing");

function refreshLifetimeSeconds(roles: string[], clientType: ClientType): number {
  if (clientType === "KIOSK") return AUTH_TTL.refreshToken.kiosk;
  if (roles.includes("admin")) return AUTH_TTL.refreshToken.admin;
  return AUTH_TTL.refreshToken.staff;
}

async function rolesOf(userId: string): Promise<string[]> {
  const rows = await db.userRole.findMany({ where: { userId }, select: { role: { select: { key: true } } } });
  return rows.map((r) => r.role.key);
}

/** Phone + PIN (staff), email + password (admin), or a one-time QR (staff). Creates a session per device. */
export async function login(input: LoginInput, ctx: RequestContext): Promise<IssuedTokens> {
  if (input.kind === "qr") return loginWithQr(input.token, input.deviceId, ctx);

  const identifier = input.kind === "staff" ? `phone:${input.phone}` : `email:${input.email}`;
  await assertNotLocked(identifier, ctx.ipAddress);

  const user =
    input.kind === "staff"
      ? await db.user.findUnique({ where: { phone: input.phone } })
      : await db.user.findUnique({ where: { email: input.email } });

  const secretHash = input.kind === "staff" ? user?.pinHash : user?.passwordHash;
  const secret = input.kind === "staff" ? input.pin : input.password;
  const valid = await verify(secretHash ?? (await dummyHash), secret).catch(() => false);

  if (!user || !secretHash || !valid || user.status !== "ACTIVE") {
    await recordAttempt(identifier, ctx.ipAddress, false, !user ? "unknown_user" : "bad_secret_or_inactive");
    throw new AuthError("invalid_credentials");
  }

  const roles = await rolesOf(user.id);

  // Staff log in with phone + PIN only; admins never log in through the staff form and vice versa.
  if (input.kind === "staff" && roles.includes("admin") && !roles.includes("staff")) {
    await recordAttempt(identifier, ctx.ipAddress, false, "wrong_login_kind");
    throw new AuthError("invalid_credentials");
  }

  // Second step for admins who have an authenticator: a code or a backup code.
  // (Admins who have not set one up yet sign in with no permissions and are
  // sent to the setup screen — see principal.ts.)
  if (input.kind === "admin" && user.totpEnabledAt) {
    const factor = await checkSecondFactor(user, input);
    if (factor === "missing") throw new AuthError("totp_required");
    if (!factor) {
      await recordAttempt(identifier, ctx.ipAddress, false, "bad_totp");
      throw new AuthError("invalid_totp");
    }
  }

  return startSession(user.id, roles, identifier, input.deviceId, ctx, "password");
}

/**
 * Staff sign-in with a one-time QR code an admin showed on screen.
 * The code works once and only for 5 minutes; only its hash is stored.
 */
async function loginWithQr(rawToken: string, deviceId: string | undefined, ctx: RequestContext): Promise<IssuedTokens> {
  const identifier = `qr:${ctx.ipAddress ?? "unknown"}`;
  await assertNotLocked(identifier, ctx.ipAddress);
  const token = await db.loginQrToken.findUnique({ where: { tokenHash: hashToken(rawToken) }, include: { user: true } });
  const now = new Date();
  if (!token || token.usedAt || token.expiresAt <= now || token.user.status !== "ACTIVE") {
    await recordAttempt(identifier, ctx.ipAddress, false, "bad_qr");
    throw new AuthError("invalid_credentials");
  }
  // Mark used first, so two phones scanning the same code can't both get in.
  const claimed = await db.loginQrToken.updateMany({ where: { id: token.id, usedAt: null }, data: { usedAt: now } });
  if (!claimed.count) throw new AuthError("invalid_credentials");
  const roles = await rolesOf(token.userId);
  if (!roles.includes("staff")) throw new AuthError("invalid_credentials");
  return startSession(token.userId, roles, identifier, deviceId, ctx, "qr");
}

/** Public demo only (the route checks DEMO_MODE): signs in a fictional account without a secret. */
export async function loginDemoUser(userId: string, ctx: RequestContext): Promise<IssuedTokens> {
  return startSession(userId, await rolesOf(userId), `demo:${userId}`, undefined, ctx, "demo");
}

async function startSession(
  userId: string,
  roles: string[],
  identifier: string,
  deviceId: string | undefined,
  ctx: RequestContext,
  method: "password" | "qr" | "demo",
): Promise<IssuedTokens> {
  const lifetime = refreshLifetimeSeconds(roles, ctx.clientType);
  const expiresAt = new Date(Date.now() + lifetime * 1000);
  const refresh = newRefreshToken();

  const session = await db.session.create({
    data: {
      userId,
      clientType: ctx.clientType,
      deviceId,
      userAgent: ctx.userAgent?.slice(0, 500),
      ipAddress: ctx.ipAddress,
      expiresAt,
      refreshTokens: { create: { tokenHash: refresh.hash, expiresAt } },
    },
  });

  await Promise.all([
    recordAttempt(identifier, ctx.ipAddress, true),
    db.auditLog.create({
      data: {
        actorId: userId,
        action: "auth.login",
        entityType: "session",
        entityId: session.id,
        after: { clientType: ctx.clientType, method },
        ipAddress: ctx.ipAddress,
      },
    }),
  ]);

  return {
    accessToken: await signAccessToken({ sub: userId, sid: session.id, roles }),
    accessTokenExpiresIn: AUTH_TTL.accessToken,
    refreshToken: refresh.token,
    refreshTokenExpiresAt: expiresAt,
    sessionId: session.id,
    userId,
  };
}

/**
 * Exchanges a refresh token for a new access token AND a new refresh token.
 * A refresh token that was already used means a copy was stolen: the whole
 * session is revoked so neither the thief nor the victim can continue.
 */
export async function refresh(rawToken: string, ctx: RequestContext): Promise<IssuedTokens> {
  const stored = await db.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { session: { include: { user: { select: { status: true } } } } },
  });

  if (!stored) throw new AuthError("refresh_invalid");

  const { session } = stored;

  if (stored.usedAt) {
    await revokeSession(session.id, "refresh_token_reuse", null, ctx.ipAddress);
    throw new AuthError("refresh_reused");
  }

  const now = new Date();
  if (session.revokedAt || stored.expiresAt <= now || session.expiresAt <= now || session.user.status !== "ACTIVE") {
    throw new AuthError("session_expired");
  }

  const roles = await rolesOf(session.userId);
  const lifetime = refreshLifetimeSeconds(roles, session.clientType);
  const expiresAt = new Date(now.getTime() + lifetime * 1000);
  const next = newRefreshToken();

  // Atomic rotation: only one concurrent request can claim this token.
  const issued = await db.$transaction(async (tx) => {
    const claimed = await tx.refreshToken.updateMany({
      where: { id: stored.id, usedAt: null },
      data: { usedAt: now },
    });
    if (claimed.count === 0) return null;
    const created = await tx.refreshToken.create({
      data: { sessionId: session.id, tokenHash: next.hash, expiresAt },
    });
    await tx.refreshToken.update({ where: { id: stored.id }, data: { replacedById: created.id } });
    await tx.session.update({
      where: { id: session.id },
      data: { expiresAt, lastSeenAt: now, ipAddress: ctx.ipAddress ?? session.ipAddress },
    });
    return created;
  });

  if (!issued) {
    // Lost a race with another refresh using the same token: treat as reuse.
    await revokeSession(session.id, "refresh_token_reuse", null, ctx.ipAddress);
    throw new AuthError("refresh_reused");
  }

  return {
    accessToken: await signAccessToken({ sub: session.userId, sid: session.id, roles }),
    accessTokenExpiresIn: AUTH_TTL.accessToken,
    refreshToken: next.token,
    refreshTokenExpiresAt: expiresAt,
    sessionId: session.id,
    userId: session.userId,
  };
}

export async function revokeSession(
  sessionId: string,
  reason: string,
  actorId: string | null,
  ipAddress: string | null,
): Promise<void> {
  const result = await db.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: reason },
  });
  if (result.count > 0) {
    await db.auditLog.create({
      data: { actorId, action: "auth.session_revoked", entityType: "session", entityId: sessionId, after: { reason }, ipAddress },
    });
  }
}

/** Signs a user out everywhere (used when deactivating staff or resetting a PIN). */
export async function revokeAllSessions(userId: string, reason: string, actorId: string | null, ipAddress: string | null) {
  const active = await db.session.findMany({ where: { userId, revokedAt: null }, select: { id: true } });
  for (const s of active) await revokeSession(s.id, reason, actorId, ipAddress);
  return active.length;
}
