import { authorize } from "@aakruti/core/rbac";
import { IMPORT_KINDS, type ImportKind } from "@aakruti/core/salary";
import { IMPORT_PERMISSION } from "@/features/import/server/service";
import { importTemplate } from "@/features/import/server/templates";
import { authed } from "@/lib/server/http";
import { AppError } from "@/lib/server/errors";

/** GET /api/v1/import/template/:kind — an Excel template to fill in for that import. */
export const GET = authed<{ kind: string }>({}, async ({ principal, params }) => {
  const kind = params.kind as ImportKind;
  if (!IMPORT_KINDS.includes(kind)) throw new AppError("not_found", 404);
  authorize(principal, IMPORT_PERMISSION[kind]);
  const { file, name } = await importTemplate(kind);
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
});
