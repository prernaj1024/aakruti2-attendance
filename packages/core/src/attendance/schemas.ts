import { z } from "zod";

/** What the phone sends when the staff member scans the kiosk QR. */
export const checkRequestSchema = z.object({
  qr: z.string().min(10).max(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().positive().max(100_000),
  deviceKey: z.string().min(16).max(128),
});
export type CheckRequest = z.infer<typeof checkRequestSchema>;

export const nightShiftToggleSchema = z.object({ on: z.boolean() });

/** Staff can ask for a correction for today and the last 3 days only. */
export const CORRECTION_WINDOW_DAYS = 3;

/** POST /attendance/work-note — what I'm working on today (required before check-out). */
export const workNoteSchema = z.object({ text: z.string().trim().max(500) });

export const workplaceLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusMeters: z.number().int().min(20).max(2000),
});

export type SessionView = {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  nightShift: boolean;
  nightPayPaise: number;
  flags: string[];
  workedMinutes: number;
};

/** GET /api/v1/attendance/today — staff home. */
export type TodayResponse = {
  now: string;
  workDate: string;
  isWeeklyOff: boolean;
  session: SessionView | null;
  canToggleNightShift: boolean;
  nightShiftMarkedByAdmin: boolean;
  shift: { start: string; end: string; breaks: { start: string; end: string }[]; fullShiftMinutes: number };
  month: { present: number; late: number; earlyLeave: number; halfDay: number; sundayWork: number };
  /** Today's work description. */
  workNote: string | null;
};

/** POST /api/v1/attendance/check result. */
export type CheckResponse = { action: "check_in" | "check_out"; session: SessionView };

/** GET /api/v1/kiosk/qr */
export type KioskQrResponse = {
  payload: string;
  expiresInSeconds: number;
  periodSeconds: number;
  workplaceName: string;
  recent: { name: string; time: string; action: "in" | "out" }[];
};

export type BoardStatus = "present" | "late" | "absent" | "checked_out" | "night" | "off";

/** GET /api/v1/attendance/board — admin Today board. */
export type BoardResponse = {
  workDate: string;
  /** False until the admin sets the workshop location (check-in is refused until then). */
  locationSet: boolean;
  counts: Record<"all" | "present" | "late" | "absent" | "checked_out" | "night", number>;
  rows: {
    userId: string;
    name: string;
    designation: string | null;
    status: BoardStatus;
    checkInAt: string | null;
    checkOutAt: string | null;
    workedMinutes: number;
    flags: string[];
    nightShift: boolean;
    workNote: string | null;
  }[];
  page: number;
  pageSize: number;
  total: number;
};

// ---------- Corrections & manual entry ----------

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "invalid_time");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date");

/**
 * Staff asks to fix a day. Times are clock times within that work day
 * ("01:30" after midnight still belongs to the same work day).
 */
export const correctionRequestSchema = z
  .object({
    workDate: date,
    checkIn: hhmm.optional().or(z.literal("")),
    checkOut: hhmm.optional().or(z.literal("")),
    reason: z.string().trim().min(3, "reason_required").max(300),
    /** "Please count this day as a full day" (e.g. came in the afternoon, worked late). */
    fullDay: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.checkIn || v.checkOut || v.fullDay), { message: "time_required", path: ["checkOut"] });
export type CorrectionRequestInput = z.infer<typeof correctionRequestSchema>;

/** Marks an admin can choose not to count for a day (with a remark). */
export const WAIVABLE_FLAGS = ["half_day", "late", "early_leave"] as const;
export type WaivableFlag = (typeof WAIVABLE_FLAGS)[number];

/**
 * Admin enters or fixes a day by hand (dead phone, broken GPS, worked late).
 * `waive`: marks not to count — e.g. ["half_day"] counts the day as a full day.
 * The reason is saved as the day's remark and in the activity log.
 */
export const manualEntrySchema = z.object({
  userId: z.uuid(),
  workDate: date,
  checkIn: hhmm,
  checkOut: hhmm.optional().or(z.literal("")),
  nightShift: z.boolean().optional(),
  waive: z.array(z.enum(WAIVABLE_FLAGS)).max(3).optional(),
  reason: z.string().trim().min(3, "reason_required").max(300),
});
export type ManualEntryInput = z.infer<typeof manualEntrySchema>;

/** Admin changes or reverses a night-shift payment (before the month is locked). */
export const nightPayEditSchema = z.object({
  rupees: z.number().int().min(0).max(5000),
  note: z.string().trim().min(3, "note_required").max(200),
});

export type CorrectionView = {
  id: string;
  user: { id: string; name: string };
  workDate: string;
  requestedCheckIn: string | null;
  requestedCheckOut: string | null;
  requestedFullDay: boolean;
  /** What the day looks like now. */
  current: { checkInAt: string; checkOutAt: string | null; flags: string[] } | null;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  decisionNote: string | null;
  createdAt: string;
};

export type CorrectionListResponse = {
  rows: CorrectionView[];
  total: number;
  page: number;
  pageSize: number;
  counts: { pending: number; approved: number; rejected: number };
};

/** One cell of the monthly grid / staff calendar. */
export type DayStatus =
  | "present"
  | "late"
  | "half_day"
  | "absent"
  | "leave"
  | "leave_unpaid"
  | "off"
  | "holiday"
  | "sunday_work"
  | "future"
  | "not_employed";

export type DayCell = {
  date: string;
  status: DayStatus;
  flags: string[];
  nightShift: boolean;
  checkInAt: string | null;
  checkOutAt: string | null;
  workedMinutes: number;
  leaveCode: string | null;
  holidayName: string | null;
  /** Marks the admin chose not to count (e.g. "half_day" → counted as a full day). */
  waived: string[];
  /** Admin's remark / reason for a manual entry or correction. */
  remark: string | null;
  /** What the staff member wrote they were working on. */
  workNote: string | null;
};

export type MonthSummary = {
  present: number;
  absent: number;
  leave: number;
  late: number;
  earlyLeave: number;
  halfDay: number;
  sundayWork: number;
  nightShifts: number;
};

/** GET /attendance/month — staff calendar (own) or one row of the admin grid. */
export type MonthCalendar = { month: string; days: DayCell[]; summary: MonthSummary };

export type MonthGridResponse = {
  month: string;
  dates: string[];
  rows: { userId: string; name: string; designation: string | null; days: DayCell[]; summary: MonthSummary }[];
  total: number;
  page: number;
  pageSize: number;
};

/** GET /attendance/grid?start= — admin week view (staff × 7 days, Monday first), or ?month= for a whole month. */
export type WeekGridResponse = {
  start: string;
  end: string;
  dates: string[];
  rows: { userId: string; name: string; designation: string | null; days: DayCell[]; summary: MonthSummary }[];
  total: number;
  page: number;
  pageSize: number;
};

export type NightReportRow = {
  sessionId: string;
  user: { id: string; name: string };
  workDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkOutSource: "STAFF" | "ADMIN" | "AUTO" | null;
  setBy: "STAFF" | "ADMIN" | "AUTO" | null;
  nightPayPaise: number;
  note: string | null;
  autoClosed: boolean;
};

export type NightReportResponse = {
  month: string;
  locked: boolean;
  rows: NightReportRow[];
  totals: { nights: number; paidNights: number; paise: number; needsReview: number };
};

export const scheduleUpdateSchema = z.object({
  shiftStart: hhmm,
  shiftEnd: hhmm,
  lateGraceMinutes: z.number().int().min(0).max(180),
  earliestCheckIn: hhmm,
  halfDayLine: hhmm,
  autoCheckoutAt: hhmm,
  breaks: z.array(z.object({ start: hhmm, end: hhmm })).max(5),
  nightPayTiers: z.array(z.object({ from: hhmm, paise: z.number().int().min(0).max(1_000_000) })).max(6),
});
export type ScheduleUpdateInput = z.infer<typeof scheduleUpdateSchema>;
