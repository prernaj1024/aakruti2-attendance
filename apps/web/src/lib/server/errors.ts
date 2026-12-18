/**
 * An expected failure with a stable `code` the clients translate
 * (see packages/i18n messages → "errors"). Anything else is a 500.
 */
export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: 400 | 403 | 404 | 409 | 422 = 400,
    readonly details?: Record<string, unknown>,
  ) {
    super(code);
    this.name = "AppError";
  }
}
