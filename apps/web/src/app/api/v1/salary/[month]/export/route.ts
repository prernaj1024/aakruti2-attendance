import { monthSchema } from "@aakruti/core/salary";
import { salarySheet } from "@/features/salary/server/exports";
import { salaryRun } from "@/features/salary/server/service";
import { authed } from "@/lib/server/http";

/** GET /api/v1/salary/:month/export — the month as an Excel file. */
export const GET = authed<{ month: string }>({ permission: "salary.read.any" }, async ({ principal, params }) => {
  const month = monthSchema.parse(params.month);
  const file = await salarySheet(await salaryRun(principal.userId, month));
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="aakruti-salary-${month}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
});
