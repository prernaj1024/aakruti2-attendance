import "server-only";
import path from "node:path";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  return value;
}

export const serverEnv = {
  get authSecret() {
    const secret = required("AUTH_SECRET");
    if (secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
    return secret;
  },
  get appUrl() {
    return process.env.APP_URL ?? "http://localhost:3000";
  },
  /** Uploaded documents (local disk for now; R2 when hosted). Default: <repo>/storage. */
  get storageDir() {
    return process.env.STORAGE_DIR ?? path.resolve(process.cwd(), "../../storage");
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  /** Public portfolio demo: one-click sign-in, fictional data, risky actions blocked. Never set on a real deployment. */
  get demoMode() {
    return process.env.DEMO_MODE === "true";
  },
  /** Vercel Cron sends this as a bearer token; protects the nightly demo reset. */
  get cronSecret() {
    return process.env.CRON_SECRET ?? null;
  },
};
