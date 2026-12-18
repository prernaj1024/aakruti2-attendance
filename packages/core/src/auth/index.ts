import { z } from "zod";

/** Token and session lifetimes (seconds). See ARCHITECTURE.md §5.1. */
export const AUTH_TTL = {
  accessToken: 15 * 60,
  refreshToken: { staff: 30 * 24 * 60 * 60, admin: 12 * 60 * 60, kiosk: 365 * 24 * 60 * 60 },
} as const;

/** Login lockout: per account and per IP (not IP alone — the workshop shares one Wi-Fi). */
export const LOGIN_LIMITS = {
  windowMinutes: 15,
  maxFailuresPerAccount: 5,
  maxFailuresPerIp: 30,
  lockMinutes: 15,
} as const;

/** Indian mobile number: 10 digits starting 6–9 (an optional +91 is stripped). */
export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?91/, ""))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "invalid_phone"));

export const pinSchema = z.string().regex(/^\d{4,6}$/, "invalid_pin");

/** 6-digit authenticator code. Spaces are ignored ("123 456"). */
export const totpCodeSchema = z
  .string()
  .transform((v) => v.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "invalid_code"));

export const totpEnableSchema = z.object({ code: totpCodeSchema });
export const totpDisableSchema = z.object({ password: z.string().min(1).max(200), code: totpCodeSchema });

/** Roles that must use an authenticator app before they can do anything else. */
export const MFA_REQUIRED_ROLES = ["admin"] as const;

export function requiresMfa(roles: readonly string[]): boolean {
  return roles.some((r) => (MFA_REQUIRED_ROLES as readonly string[]).includes(r));
}

export const staffLoginSchema = z.object({
  kind: z.literal("staff"),
  phone: phoneSchema,
  pin: pinSchema,
  deviceId: z.string().min(8).max(128).optional(),
});

export const adminLoginSchema = z.object({
  kind: z.literal("admin"),
  email: z.string().trim().toLowerCase().email("invalid_email"),
  password: z.string().min(8, "invalid_password").max(200),
  totpCode: totpCodeSchema.optional(),
  /** Instead of a TOTP code when the phone is lost. One-time use. */
  backupCode: z.string().trim().min(8).max(12).optional(),
  deviceId: z.string().min(8).max(128).optional(),
});

/** Staff sign-in by scanning a one-time QR code the admin shows (valid 5 minutes). */
export const qrLoginSchema = z.object({
  kind: z.literal("qr"),
  token: z.string().regex(/^AAKL\.[A-Za-z0-9_-]{20,64}$/, "invalid_qr"),
  deviceId: z.string().min(8).max(128).optional(),
});

export const loginSchema = z.discriminatedUnion("kind", [staffLoginSchema, adminLoginSchema, qrLoginSchema]);
export type LoginInput = z.infer<typeof loginSchema>;

/** Mobile clients send the refresh token in the body; web uses an httpOnly cookie. */
export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200).optional() });

/** Shape returned by GET /api/v1/auth/me — safe to send to any client. */
export type MeResponse = {
  user: { id: string; name: string; phone: string | null; email: string | null; locale: "en" | "hi" };
  roles: string[];
  permissions: string[];
  session: { id: string; clientType: "WEB" | "MOBILE" | "KIOSK" };
  /** True when the user must set up the authenticator before using the app. */
  mfaSetupRequired: boolean;
};

export type TotpSetupResponse = {
  /** For typing into the app by hand, grouped in fours. */
  manualKey: string;
  otpauthUri: string;
  /** QR code as an SVG string. */
  qrSvg: string;
};

export type TotpEnableResponse = { backupCodes: string[] };
