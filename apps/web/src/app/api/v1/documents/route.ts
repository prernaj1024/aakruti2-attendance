import { NextResponse } from "next/server";
import { documentPeople } from "@/features/documents/server/service";
import { authed } from "@/lib/server/http";

const FILTERS = ["review", "with", "all"] as const;

/** GET /api/v1/documents?filter=review|with|all&q= — documents grouped by person (titles only). */
export const GET = authed({ permission: "documents.manage" }, async ({ req, principal }) => {
  const sp = req.nextUrl.searchParams;
  const filter = FILTERS.find((f) => f === sp.get("filter")) ?? "with";
  return NextResponse.json(await documentPeople(principal.userId, { filter, q: (sp.get("q") ?? "").slice(0, 60) }));
});
