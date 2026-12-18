import { NextResponse } from "next/server";
import { board } from "@/features/attendance/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/attendance/board?filter=&page=&q= — admin Today board, paged on the server. */
export const GET = authed({ permission: "attendance.read.any" }, async ({ req, principal }) => {
  const sp = req.nextUrl.searchParams;
  return NextResponse.json(
    await board(principal.userId, {
      filter: sp.get("filter") ?? "all",
      page: Number(sp.get("page") ?? 1) || 1,
      q: (sp.get("q") ?? "").slice(0, 100),
      pageSize: Number(sp.get("pageSize") ?? 10) || 10,
    }),
  );
});
