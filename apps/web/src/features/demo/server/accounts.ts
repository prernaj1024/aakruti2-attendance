import "server-only";
import { db } from "@aakruti/db";

/** The demo admin signs in only through the one-click demo button (no password, no authenticator). */
export const DEMO_ADMIN_EMAIL = "demo.admin@aakruti.demo";

/** The fictional staff the demo is built around (the same five the local seed creates). */
export const DEMO_STAFF = {
  demo: { phone: "9000000001", name: "Demo Staff", designation: "Polisher", salary: 12_000 },
  anil: { phone: "9000000002", name: "Anil Sharma", designation: "Setter", salary: 18_000 },
  bhavna: { phone: "9000000003", name: "Bhavna Kulkarni", designation: "Polisher", salary: 15_000 },
  chetan: { phone: "9000000004", name: "Chetan Rao", designation: "Caster", salary: 21_000 },
  divya: { phone: "9000000005", name: "Divya Iyer", designation: "Designer", salary: 25_000 },
} as const;

export type DemoWho = keyof typeof DEMO_STAFF;

/** "Try as staff" signs in as this person. */
export const DEMO_LOGIN_STAFF: DemoWho = "demo";

const DEMO_PHONES: string[] = Object.values(DEMO_STAFF).map((s) => s.phone);

export async function demoAccount(as: "admin" | "staff") {
  const where = as === "admin" ? { email: DEMO_ADMIN_EMAIL } : { phone: DEMO_STAFF[DEMO_LOGIN_STAFF].phone };
  return db.user.findFirst({ where: { ...where, status: "ACTIVE" }, select: { id: true } });
}

/** Accounts the demo depends on: visitors may not change their PIN, phone or status. */
export async function isDemoAccount(userId: string): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, phone: true } });
  return Boolean(user && (user.email === DEMO_ADMIN_EMAIL || (user.phone && DEMO_PHONES.includes(user.phone))));
}
