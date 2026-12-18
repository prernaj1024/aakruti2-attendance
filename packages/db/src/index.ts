import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.ts";

export * from "./generated/prisma/client.ts";

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set (see .env.example)");
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

// One client per process; survives hot reload in development.
const globalForDb = globalThis as unknown as { __aakrutiDb?: ReturnType<typeof createClient> };

export const db = globalForDb.__aakrutiDb ?? createClient();

if (process.env.NODE_ENV !== "production") globalForDb.__aakrutiDb = db;

export type Db = typeof db;
