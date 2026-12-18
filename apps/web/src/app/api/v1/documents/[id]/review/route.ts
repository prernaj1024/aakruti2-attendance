import { NextResponse } from "next/server";
import { decisionSchema } from "@aakruti/core/leave";
import { reviewDocument } from "@/features/documents/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/documents/:id/review — { approve, note? }. Rejecting asks the staff member for a new upload. */
export const POST = authed<{ id: string }>({ permission: "documents.manage" }, async ({ req, principal, params }) => {
  const { approve, note } = decisionSchema.parse(await req.json());
  return NextResponse.json(await reviewDocument(principal.userId, params.id, approve, note ?? "", clientIp(req)));
});
