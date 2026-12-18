import { NextResponse } from "next/server";
import { z } from "zod";
import { addAllFestivals } from "@/features/leave/server/service";
import { authed, clientIp } from "@/lib/server/http";

/** POST /api/v1/holidays/festivals — { year }: make all of the year's listed festivals paid holidays. */
export const POST = authed({ permission: "holidays.manage" }, async ({ req, principal }) => {
  const { year } = z.object({ year: z.string().regex(/^\d{4}$/) }).parse(await req.json());
  return NextResponse.json(await addAllFestivals(principal.userId, year, clientIp(req)));
});
