import { NextResponse } from "next/server";
import { workNoteSchema } from "@aakruti/core/attendance";
import { saveWorkNote } from "@/features/attendance/server/service";
import { authed } from "@/lib/server/http";

/** POST /api/v1/attendance/work-note — { text } what I'm working on today; empty clears it. */
export const POST = authed({ permission: "attendance.check.self" }, async ({ req, principal }) => {
  const { text } = workNoteSchema.parse(await req.json());
  return NextResponse.json(await saveWorkNote(principal.userId, text));
});
