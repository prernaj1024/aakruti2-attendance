/** Auth failures with a stable `code` the clients translate. */
export type AuthErrorCode =
  | "invalid_credentials"
  | "account_locked"
  | "totp_required"
  | "invalid_totp"
  | "totp_already_enabled"
  | "totp_not_started"
  | "totp_not_enabled"
  | "unauthenticated"
  | "session_expired"
  | "refresh_invalid"
  | "refresh_reused";

export class AuthError extends Error {
  constructor(
    readonly code: AuthErrorCode,
    readonly status: 400 | 401 | 409 | 429 = 401,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = "AuthError";
  }
}
