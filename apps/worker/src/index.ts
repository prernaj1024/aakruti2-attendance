/**
 * Background jobs. Runs beside the web app (`pnpm dev` starts both).
 *
 * Every minute (each job is idempotent, so running often is safe):
 *  - auto check-out at 6:20 pm (recorded 6:00 pm) for anyone without night shift,
 *  - auto close night shifts at 2:00 am (no night pay without a real check-out),
 *  - 6:00 pm reminder to anyone still checked in,
 *  - leave: monthly credit on the 1st, lapse for no-carry types, yearly reset on 1 January,
 *  - comp-off: earned after 4 h+ of Sunday work, lapses after 60 days (warned 7 days before),
 *  - national holidays (26 Jan, 15 Aug, 2 Oct) added for this year and next.
 * Absences are not stored — they are worked out from "no session, no leave, not a day off".
 *
 * Pages also apply these on read, so nothing is wrong if the worker is briefly
 * down. A Postgres advisory lock makes sure only one worker runs a tick.
 */
import { existsSync } from "node:fs";
import path from "node:path";

const rootEnv = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const { db } = await import("@aakruti/db");
const { applyAutoCheckouts, applyCompOffs, applyLeaveCredits, ensureNationalHolidays, sendNightReminders, todayWorkDate } = await import("@aakruti/server");

const EVERY_MS = 60_000;
const LOCK_KEY = 4_242_001; // any fixed number, shared by all worker instances

async function tick() {
  const rows = await db.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_lock(${LOCK_KEY}) AS locked`;
  if (!rows[0]?.locked) return;
  const log = (msg: string) => console.log(`[${new Date().toISOString()}] ${msg}`);
  const jobs: [string, () => Promise<string | null>][] = [
    ["auto check-out", async () => ((n) => (n ? `closed ${n} session(s)` : null))(await applyAutoCheckouts())],
    ["night reminder", async () => ((n) => (n ? `sent ${n}` : null))(await sendNightReminders())],
    ["leave credits", async () => ((n) => (n ? `${n} ledger entries` : null))(await applyLeaveCredits())],
    [
      "national holidays",
      async () => {
        const year = Number(todayWorkDate().slice(0, 4));
        const n = await ensureNationalHolidays([String(year), String(year + 1)]);
        return n ? `added ${n}` : null;
      },
    ],
    ["comp-off", async () => ((r) => (r.earned || r.lapsed ? `earned ${r.earned}, lapsed ${r.lapsed}` : null))(await applyCompOffs())],
  ];
  try {
    for (const [name, run] of jobs) {
      try {
        const result = await run();
        if (result) log(`${name}: ${result}`);
      } catch (err) {
        console.error(`${name} failed`, err);
      }
    }
  } finally {
    await db.$queryRaw`SELECT pg_advisory_unlock(${LOCK_KEY})`;
  }
}

console.log("AAKRUTI worker started — jobs run every minute");
await tick();
const timer = setInterval(() => void tick(), EVERY_MS);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    clearInterval(timer);
    await db.$disconnect();
    process.exit(0);
  });
}
