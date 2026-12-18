import "server-only";
import QRCode from "qrcode";
import { verify } from "@node-rs/argon2";
import type { TotpEnableResponse, TotpSetupResponse } from "@aakruti/core/auth";
import { db } from "@aakruti/db";
import { semantic } from "@aakruti/tokens";
import { AuthError } from "./errors";
import {
  decryptSecret,
  encryptSecret,
  generateBackupCodes,
  generateTotpSecret,
  hashBackupCode,
  otpauthUri,
  verifyTotp,
} from "./totp";

type SecondFactor = { totpCode?: string; backupCode?: string };
type TotpUser = { id: string; totpSecretEnc: string | null; totpLastUsedStep: number | null };

/**
 * Checks the second step of an admin login: an authenticator code, or a
 * one-time backup code. Returns "missing" when neither was sent.
 */
export async function checkSecondFactor(user: TotpUser, factor: SecondFactor): Promise<boolean | "missing"> {
  if (factor.totpCode) return consumeTotp(user, factor.totpCode);
  if (factor.backupCode) {
    const used = await db.totpBackupCode.updateMany({
      where: { userId: user.id, codeHash: hashBackupCode(factor.backupCode), usedAt: null },
      data: { usedAt: new Date() },
    });
    if (used.count > 0) {
      await db.auditLog.create({ data: { actorId: user.id, action: "auth.backup_code_used", entityType: "user", entityId: user.id } });
    }
    return used.count > 0;
  }
  return "missing";
}

/** Verifies a code and records its time step so the same code can't be replayed. */
async function consumeTotp(user: TotpUser, code: string): Promise<boolean> {
  if (!user.totpSecretEnc) return false;
  const step = verifyTotp(decryptSecret(user.totpSecretEnc), code, user.totpLastUsedStep);
  if (step === null) return false;
  // Conditional update: a parallel request with the same code loses.
  const claimed = await db.user.updateMany({
    where: { id: user.id, OR: [{ totpLastUsedStep: null }, { totpLastUsedStep: { lt: step } }] },
    data: { totpLastUsedStep: step },
  });
  return claimed.count > 0;
}

/** Step 1: create a secret (not active yet) and the QR code to scan. Repeating it replaces the pending secret. */
export async function startTotpSetup(userId: string): Promise<TotpSetupResponse> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, phone: true, name: true, totpEnabledAt: true } });
  if (user.totpEnabledAt) throw new AuthError("totp_already_enabled", 409);

  const secret = generateTotpSecret();
  await db.user.update({
    where: { id: userId },
    data: { totpSecretEnc: encryptSecret(secret), totpLastUsedStep: null },
  });

  const uri = otpauthUri(secret, user.email ?? user.phone ?? user.name);
  const qrSvg = await QRCode.toString(uri, {
    type: "svg",
    margin: 1,
    errorCorrectionLevel: "M",
    // Transparent background: the QR sits on the card's soft ivory tile.
    color: { dark: semantic.text, light: "#00000000" },
  });

  return { manualKey: secret.match(/.{1,4}/g)!.join(" "), otpauthUri: uri, qrSvg };
}

/** Step 2: prove the app works by entering a code. Turns TOTP on and returns backup codes (shown once). */
export async function enableTotp(userId: string, code: string, ipAddress: string | null): Promise<TotpEnableResponse> {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, totpSecretEnc: true, totpEnabledAt: true, totpLastUsedStep: true },
  });
  if (user.totpEnabledAt) throw new AuthError("totp_already_enabled", 409);
  if (!user.totpSecretEnc) throw new AuthError("totp_not_started", 400);
  if (!(await consumeTotp(user, code))) throw new AuthError("invalid_totp", 400);

  const codes = generateBackupCodes();
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { totpEnabledAt: new Date() } }),
    db.totpBackupCode.deleteMany({ where: { userId } }),
    db.totpBackupCode.createMany({ data: codes.map((c) => ({ userId, codeHash: hashBackupCode(c) })) }),
    db.auditLog.create({ data: { actorId: userId, action: "auth.totp_enabled", entityType: "user", entityId: userId, ipAddress } }),
  ]);
  return { backupCodes: codes };
}

/** Turn TOTP off — needs the password AND a current code. Admins then lose access until they set it up again. */
export async function disableTotp(userId: string, password: string, code: string, ipAddress: string | null) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, passwordHash: true, totpSecretEnc: true, totpEnabledAt: true, totpLastUsedStep: true },
  });
  if (!user.totpEnabledAt) throw new AuthError("totp_not_enabled", 400);
  const passwordOk = user.passwordHash ? await verify(user.passwordHash, password).catch(() => false) : false;
  if (!passwordOk || !(await consumeTotp(user, code))) throw new AuthError("invalid_credentials", 400);

  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { totpEnabledAt: null, totpSecretEnc: null, totpLastUsedStep: null } }),
    db.totpBackupCode.deleteMany({ where: { userId } }),
    db.auditLog.create({ data: { actorId: userId, action: "auth.totp_disabled", entityType: "user", entityId: userId, ipAddress } }),
  ]);
}

export async function totpStatus(userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { totpEnabledAt: true } });
  const remainingBackupCodes = user.totpEnabledAt
    ? await db.totpBackupCode.count({ where: { userId, usedAt: null } })
    : 0;
  return { enabled: Boolean(user.totpEnabledAt), enabledAt: user.totpEnabledAt, remainingBackupCodes };
}
