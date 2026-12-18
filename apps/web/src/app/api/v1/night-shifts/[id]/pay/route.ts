import { NextResponse } from "next/server";
import { nightPayEditSchema } from "@aakruti/core/attendance";
import { editNightPay } from "@/features/attendance/server/corrections";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/night-shifts/:sessionId/pay — { rupees, note }: change or reverse a night payment. */
export const POST = authed<{ id: string }>({ permission: "salary.run" }, async ({ req, principal, params }) => {
  const { rupees, note } = nightPayEditSchema.parse(await req.json());
  await editNightPay(principal.userId, params.id, rupees, note, clientIp(req));
  return NextResponse.json({ ok: true });
});
