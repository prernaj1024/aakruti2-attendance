import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { AUTH_TTL } from "@aakruti/core/auth";
import { serverEnv } from "@/lib/server/env";

const ISSUER = "aakruti";
const AUDIENCE = "aakruti-api";

export type AccessClaims = {
  /** user id */
  sub: string;
  /** session id */
  sid: string;
  roles: string[];
};

const key = () => new TextEncoder().encode(serverEnv.authSecret);

export async function signAccessToken(claims: AccessClaims): Promise<string> {
  return new SignJWT({ sid: claims.sid, roles: claims.roles })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${AUTH_TTL.accessToken}s`)
    .sign(key());
}

/** Returns the claims, or null if the token is missing, forged or expired. */
export async function verifyAccessToken(token: string | undefined | null): Promise<AccessClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: ISSUER, audience: AUDIENCE, algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") return null;
    const roles = Array.isArray(payload.roles) ? payload.roles.filter((r): r is string => typeof r === "string") : [];
    return { sub: payload.sub, sid: payload.sid, roles };
  } catch {
    return null;
  }
}

/** A new opaque refresh token (shown to the client once) and the hash we store. */
export function newRefreshToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
