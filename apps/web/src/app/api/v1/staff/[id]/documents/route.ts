import { NextResponse } from "next/server";
import { listDocuments, uploadDocument } from "@/features/documents/server/service";
import { AppError } from "@/lib/server/errors";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/staff/:id/documents */
export const GET = authed<{ id: string }>({ permission: "staff.read.any" }, async ({ principal, params }) =>
  NextResponse.json({ rows: await listDocuments({ userId: principal.userId, isAdmin: true }, params.id) }),
);

/** POST /api/v1/staff/:id/documents — multipart: file, title, category. PDF / JPG / PNG / WebP up to 10 MB. */
export const POST = authed<{ id: string }>({ permission: "documents.manage" }, async ({ req, principal, params }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("file_required", 422);
  const doc = await uploadDocument(
    principal.userId,
    params.id,
    { title: String(form.get("title") ?? ""), category: String(form.get("category") ?? "other"), file },
    clientIp(req),
  );
  return NextResponse.json(doc, { status: 201 });
});
