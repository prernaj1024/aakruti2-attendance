import { NextResponse } from "next/server";
import { listDocuments, uploadOwnDocument } from "@/features/documents/server/service";
import { AppError } from "@/lib/server/errors";
import { authed, clientIp } from "@/lib/server/http";

/** GET /api/v1/documents/mine */
export const GET = authed({ permission: "documents.read.own" }, async ({ principal }) =>
  NextResponse.json({ rows: await listDocuments({ userId: principal.userId, isAdmin: false }, principal.userId) }),
);

/** POST /api/v1/documents/mine — multipart: file, title, category, replaces? (a rejected document). Waits for admin review. */
export const POST = authed({ permission: "documents.upload.own" }, async ({ req, principal }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("file_required", 422);
  const replaces = String(form.get("replaces") ?? "");
  const doc = await uploadOwnDocument(
    principal.userId,
    { title: String(form.get("title") ?? ""), category: String(form.get("category") ?? ""), file, replaces: replaces || undefined },
    clientIp(req),
  );
  return NextResponse.json(doc, { status: 201 });
});
