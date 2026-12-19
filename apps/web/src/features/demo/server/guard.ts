import "server-only";
import { isDemoAccount } from "./accounts";

/**
 * Writes the public demo refuses: anything that could lock other visitors out
 * (authenticator, sessions, demo accounts' PIN / phone / status), break check-in
 * for everyone (workshop location, test mode, shift rules), or store files.
 */
const ALWAYS_BLOCKED = [
  /^\/api\/v1\/auth\/totp(\/|$)/,
  /^\/api\/v1\/auth\/sessions(\/|$)/,
  /^\/api\/v1\/settings(\/|$)/,
  /^\/api\/v1\/test-qr$/,
  /^\/api\/v1\/documents(\/|$)/,
  /^\/api\/v1\/import(\/|$)/,
  /^\/api\/v1\/kiosks(\/|$)/,
];

const DEMO_ACCOUNT_EDIT = /^\/api\/v1\/staff\/([^/]+)(\/(pin|reset-pin|status))?$/;

export async function demoBlocked(pathname: string): Promise<boolean> {
  if (ALWAYS_BLOCKED.some((re) => re.test(pathname))) return true;
  const staffId = DEMO_ACCOUNT_EDIT.exec(pathname)?.[1];
  return Boolean(staffId && staffId !== "options" && (await isDemoAccount(staffId)));
}
