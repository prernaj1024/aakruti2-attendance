/**
 * Development helper: creates or removes a throwaway admin for UI testing.
 *   tsx src/dev-qa-admin.ts create   → uses QA_ADMIN_EMAIL / QA_ADMIN_PASSWORD from .env
 *   tsx src/dev-qa-admin.ts remove
 * Refuses to run in production.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { hash } from "@node-rs/argon2";

const rootEnv = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
if (process.env.NODE_ENV === "production") throw new Error("Not in production");

const { db } = await import("./index.ts");
const email = process.env.QA_ADMIN_EMAIL;
const password = process.env.QA_ADMIN_PASSWORD;
if (!email || !password) throw new Error("Set QA_ADMIN_EMAIL and QA_ADMIN_PASSWORD in .env");

try {
  if (process.argv[2] === "remove") {
    const removed = await db.user.deleteMany({ where: { email } });
    console.log(`Removed ${removed.count} QA admin(s)`);
  } else {
    const admin = await db.role.findUniqueOrThrow({ where: { key: "admin" } });
    const workplace = await db.workplace.findFirst();
    await db.user.deleteMany({ where: { email } });
    await db.user.create({
      data: {
        name: "QA Admin",
        email,
        passwordHash: await hash(password),
        workplaceId: workplace?.id,
        roles: { create: { roleId: admin.id } },
      },
    });
    console.log(`Created QA admin ${email} (no authenticator yet)`);
  }
} finally {
  await db.$disconnect();
}
