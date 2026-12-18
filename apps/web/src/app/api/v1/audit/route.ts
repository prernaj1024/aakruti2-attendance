import { NextResponse } from "next/server";
import { auditLog } from "@/features/admin/server/audit";
import { authed } from "@/lib/server/http";

/** GET /api/v1/audit?page=&action=leave&q=name — activity log. */
export const GET = authed({ permission: "audit.read" }, async ({ req, principal }) => {
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    await auditLog(principal.userId, {
      page: Number(sp.get("page") ?? 1) || 1,
      action: (sp.get("action") ?? "").replace(/[^a-z_]/g, "").slice(0, 30),
      q: (sp.get("q") ?? "").slice(0, 60),
    }),
  );
});
