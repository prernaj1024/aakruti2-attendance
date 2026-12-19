import "server-only";
import { requiresMfa } from "@aakruti/core/auth";
import { isPermission, type Permission, type Principal } from "@aakruti/core/rbac";
import { db } from "@aakruti/db";
import { DEMO_ADMIN_EMAIL } from "@/features/demo/server/accounts";
import { serverEnv } from "@/lib/server/env";
import { verifyAccessToken } from "./tokens";

/**
 * Turns an access token into a Principal. "Session-based": besides checking the
 * signature, the session must still be active and the user still ACTIVE, so
 * logout or deactivation takes effect immediately. Roles and permissions are
 * read fresh from the database, so role changes also apply at once.
 */
export async function principalFromAccessToken(token: string | undefined | null): Promise<Principal | null> {
  const claims = await verifyAccessToken(token);
  if (!claims) return null;

  const session = await db.session.findUnique({
    where: { id: claims.sid },
    select: {
      id: true,
      userId: true,
      revokedAt: true,
      expiresAt: true,
      user: {
        select: {
          status: true,
          email: true,
          totpEnabledAt: true,
          roles: {
            select: {
              role: { select: { key: true, permissions: { select: { permission: { select: { key: true } } } } } },
            },
          },
        },
      },
    },
  });

  if (!session || session.userId !== claims.sub) return null;
  if (session.revokedAt || session.expiresAt <= new Date()) return null;
  if (session.user.status !== "ACTIVE") return null;

  const roles = session.user.roles.map((ur) => ur.role.key);

  // Admins without an authenticator get no permissions at all until they set
  // one up — every permission-guarded route then answers 403 automatically.
  // The public demo's admin is the one exception (visitors can't set one up).
  const isDemoAdmin = serverEnv.demoMode && session.user.email === DEMO_ADMIN_EMAIL;
  const mfaSetupRequired = requiresMfa(roles) && !session.user.totpEnabledAt && !isDemoAdmin;

  const permissions = new Set<Permission>();
  if (!mfaSetupRequired) {
    for (const ur of session.user.roles) {
      for (const rp of ur.role.permissions) {
        if (isPermission(rp.permission.key)) permissions.add(rp.permission.key);
      }
    }
  }

  return { userId: session.userId, sessionId: session.id, roles, permissions, mfaSetupRequired };
}
