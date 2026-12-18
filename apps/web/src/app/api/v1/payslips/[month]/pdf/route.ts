import { can } from "@aakruti/core/rbac";
import { monthSchema } from "@aakruti/core/salary";
import { payslipPdf } from "@/features/salary/server/exports";
import { payslip } from "@/features/salary/server/service";
import { AppError } from "@/lib/server/errors";
import { authed } from "@/lib/server/http";

/** GET /api/v1/payslips/:month/pdf[?userId=] — own payslip, or any staff member's for admins. */
export const GET = authed<{ month: string }>({}, async ({ req, principal, params }) => {
  const month = monthSchema.parse(params.month);
  const isAdmin = can(principal, "salary.read.any");
  if (!isAdmin && !can(principal, "salary.read.own")) throw new AppError("forbidden", 403);
  const userId = (isAdmin && req.nextUrl.searchParams.get("userId")) || principal.userId;
  const view = await payslip({ userId: principal.userId, isAdmin }, userId, month);
  const pdf = await payslipPdf(view);
  const safeName = view.staff.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "staff";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="payslip-${month}-${safeName}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
});
