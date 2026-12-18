import type { Permission } from "./permissions";

/** Who is making the request — built from a verified session, never from the client. */
export type Principal = {
  userId: string;
  sessionId: string;
  roles: string[];
  permissions: ReadonlySet<Permission>;
  /**
   * True for a role that requires an authenticator (admin) before it is set up.
   * Such a principal holds NO permissions until setup is finished.
   */
  mfaSetupRequired: boolean;
};

export class ForbiddenError extends Error {
  readonly code = "FORBIDDEN";
  constructor(readonly permission: string) {
    super(`Missing permission: ${permission}`);
    this.name = "ForbiddenError";
  }
}

export function can(principal: Principal | null | undefined, permission: Permission): boolean {
  return Boolean(principal?.permissions.has(permission));
}

/** Throws unless the principal holds the permission. Default is deny. */
export function authorize(principal: Principal | null | undefined, permission: Permission): asserts principal is Principal {
  if (!can(principal, permission)) throw new ForbiddenError(permission);
}

/**
 * Own-vs-any check for records that belong to a user:
 * allowed with `<area>.read.any`, or with `<area>.read.own` when it is your record.
 */
export function authorizeOwned(
  principal: Principal | null | undefined,
  ownerId: string,
  perms: { own: Permission; any: Permission },
): asserts principal is Principal {
  if (can(principal, perms.any)) return;
  if (principal && principal.userId === ownerId && can(principal, perms.own)) return;
  throw new ForbiddenError(perms.any);
}
