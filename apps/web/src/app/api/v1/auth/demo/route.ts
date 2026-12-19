import { NextResponse } from "next/server";
import { z } from "zod";
import { setAuthCookies } from "@/features/auth/server/cookies";
import { loginDemoUser } from "@/features/auth/server/service";
import { demoAccount } from "@/features/demo/server/accounts";
import { ensureDemoToday, resetDemo } from "@/features/demo/server/reset";
import { serverEnv } from "@/lib/server/env";
import { errorResponse, open, requestContext } from "@/lib/server/http";

export const maxDuration = 60;

/**
 * POST /api/v1/auth/demo — { as: "admin" | "staff" }
 * Public portfolio demo only: one-click sign-in as a fictional account. 404 unless DEMO_MODE=true.
 */
export const POST = open(async ({ req }) => {
  if (!serverEnv.demoMode) return errorResponse(404, "not_found");
  const { as } = z.object({ as: z.enum(["admin", "staff"]) }).parse(await req.json());

  let account = await demoAccount(as);
  if (!account) {
    // First visit after deploying: build the demo data.
    await resetDemo();
    account = await demoAccount(as);
  }
  if (!account) return errorResponse(503, "demo_not_ready");
  await ensureDemoToday();

  const tokens = await loginDemoUser(account.id, requestContext(req));
  const res = NextResponse.json({ ok: true, home: as === "admin" ? "/admin" : "/home" });
  setAuthCookies(res, tokens);
  return res;
});
