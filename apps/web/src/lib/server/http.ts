import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { ForbiddenError, authorize, type Permission, type Principal } from "@aakruti/core/rbac";
import type { ClientType } from "@aakruti/db";
import { ACCESS_COOKIE } from "@/features/auth/server/cookies";
import { AuthError } from "@/features/auth/server/errors";
import { principalFromAccessToken } from "@/features/auth/server/principal";
import type { RequestContext } from "@/features/auth/server/service";
import { demoBlocked } from "@/features/demo/server/guard";
import { serverEnv } from "./env";
import { AppError } from "./errors";

/** JSON error body shared by every endpoint: `{ error: { code, message?, details? } }`. */
export function errorResponse(status: number, code: string, details?: unknown) {
  return NextResponse.json({ error: { code, ...(details ? { details } : {}) } }, { status });
}

export function clientIp(req: NextRequest): string | null {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
}

/** Mobile apps send `X-Client: mobile` and use bearer tokens; everything else is the web app. */
export function clientTypeOf(req: NextRequest): ClientType {
  const header = req.headers.get("x-client")?.toLowerCase();
  if (header === "mobile") return "MOBILE";
  if (header === "kiosk") return "KIOSK";
  return "WEB";
}

export function requestContext(req: NextRequest): RequestContext {
  return { ipAddress: clientIp(req), userAgent: req.headers.get("user-agent"), clientType: clientTypeOf(req) };
}

function bearerToken(req: NextRequest): string | null {
  const header = req.headers.get("authorization");
  return header?.startsWith("Bearer ") ? header.slice(7).trim() : null;
}

/**
 * CSRF guard for cookie-authenticated writes: the Origin must be our own site —
 * APP_URL, or the host the request actually arrived on (e.g. an HTTPS tunnel).
 */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = new Set(
    [new URL(serverEnv.appUrl).host, req.nextUrl.host, req.headers.get("x-forwarded-host"), req.headers.get("host")].filter(
      (h): h is string => Boolean(h),
    ),
  );
  return hosts.has(originHost);
}

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

type Handler<Ctx> = (args: { req: NextRequest; principal: Principal; params: Ctx }) => Promise<Response>;
type PublicHandler<Ctx> = (args: { req: NextRequest; params: Ctx }) => Promise<Response>;

function mapError(err: unknown): Response {
  if (err instanceof AuthError) return errorResponse(err.status, err.code, err.details);
  if (err instanceof AppError) return errorResponse(err.status, err.code, err.details);
  if (err instanceof ForbiddenError) return errorResponse(403, "forbidden", { permission: err.permission });
  if (err instanceof ZodError) {
    return errorResponse(400, "invalid_input", err.issues.map((i) => ({ path: i.path.join("."), code: i.message })));
  }
  if (err instanceof SyntaxError) return errorResponse(400, "invalid_json");
  console.error(err);
  return errorResponse(500, "internal_error");
}

/**
 * Wraps a route handler that needs a signed-in user.
 *   export const GET = authed({ permission: "roles.manage" }, async ({ principal }) => …)
 * - Accepts a bearer token (mobile) or the access cookie (web).
 * - Cookie-authenticated writes must come from our own origin (CSRF).
 * - Optional `permission` is enforced before the handler runs (default deny).
 */
export function authed<Ctx = Record<string, never>>(
  options: { permission?: Permission },
  handler: Handler<Ctx>,
) {
  return async (req: NextRequest, context: { params: Promise<Ctx> }) => {
    try {
      const bearer = bearerToken(req);
      const cookie = req.cookies.get(ACCESS_COOKIE)?.value;
      if (!bearer && cookie && WRITE_METHODS.has(req.method) && !sameOrigin(req)) {
        return errorResponse(403, "bad_origin");
      }
      const principal = await principalFromAccessToken(bearer ?? cookie);
      if (!principal) return errorResponse(401, "unauthenticated");
      if (options.permission) authorize(principal, options.permission);
      if (serverEnv.demoMode && WRITE_METHODS.has(req.method) && (await demoBlocked(req.nextUrl.pathname))) {
        return errorResponse(403, "demo_read_only");
      }
      return await handler({ req, principal, params: await context.params });
    } catch (err) {
      return mapError(err);
    }
  };
}

/** Wraps a public route handler with the same error handling (and CSRF check for web writes). */
export function open<Ctx = Record<string, never>>(handler: PublicHandler<Ctx>) {
  return async (req: NextRequest, context: { params: Promise<Ctx> }) => {
    try {
      if (WRITE_METHODS.has(req.method) && clientTypeOf(req) === "WEB" && !sameOrigin(req)) {
        return errorResponse(403, "bad_origin");
      }
      return await handler({ req, params: await context.params });
    } catch (err) {
      return mapError(err);
    }
  };
}
