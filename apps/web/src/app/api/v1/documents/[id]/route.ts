import { NextResponse } from "next/server";
import { can } from "@aakruti/core/rbac";
import { deleteDocument, readDocument } from "@/features/documents/server/service";
import { AppError } from "@/lib/server/errors";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/documents/:id[?download=1] — the file (own, or any for admins). */
export const GET = authed<{ id: string }>({}, async ({ req, principal, params }) => {
  const isAdmin = can(principal, "documents.manage");
  if (!isAdmin && !can(principal, "documents.read.own")) throw new AppError("forbidden", 403);
  const { doc, data } = await readDocument({ userId: principal.userId, isAdmin }, params.id);
  const disposition = req.nextUrl.searchParams.get("download") ? "attachment" : "inline";
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

/** DELETE /api/v1/documents/:id */
export const DELETE = authed<{ id: string }>({ permission: "documents.manage" }, async ({ req, principal, params }) => {
  await deleteDocument(principal.userId, params.id, clientIp(req));
  return NextResponse.json({ ok: true });
});
