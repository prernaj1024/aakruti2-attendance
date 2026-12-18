import { NextResponse } from "next/server";
import { authorize } from "@aakruti/core/rbac";
import { IMPORT_KINDS, type ImportKind } from "@aakruti/core/salary";
import { IMPORT_PERMISSION, runImport } from "@/features/import/server/service";
import { authed, clientIp } from "@/lib/server/http";
import { AppError } from "@/lib/server/errors";

/**
 * POST /api/v1/import — multipart: kind (staff | attendance | salary | adjustments, or "auto" to tell
 * from the columns), file (.xlsx / .csv),
 * dryRun ("1" = check every row and report, save nothing). Rows with problems are left out.
 */
export const POST = authed({}, async ({ req, principal }) => {
  const form = await req.formData();
  const kind = String(form.get("kind") ?? "auto") as ImportKind | "auto";
  if (kind !== "auto" && !IMPORT_KINDS.includes(kind)) throw new AppError("invalid_input", 400);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) throw new AppError("import_no_file", 422);
  return NextResponse.json(await runImport(principal.userId, kind, file, form.get("dryRun") === "1", clientIp(req), (k) => authorize(principal, IMPORT_PERMISSION[k])));
});
