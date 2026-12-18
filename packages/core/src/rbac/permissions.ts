/**
 * Every permission in the system — the single source of truth.
 * Synced to the database by the seed; checked on the server by `authorize()`.
 *
 * Naming: `<area>.<action>[.<scope>]`
 *   scope `own` = only the user's own records, `any` = everyone's.
 */
export const PERMISSIONS = {
  // Attendance
  "attendance.check.self": "Check in and out for yourself",
  "attendance.read.own": "See your own attendance",
  "attendance.read.any": "See everyone's attendance",
  "attendance.correct.request": "Ask for a correction to your attendance",
  "attendance.correct.any": "Approve corrections and enter attendance manually",

  // Night shift
  "nightshift.toggle.own": "Turn on night shift for yourself",
  "nightshift.mark.any": "Mark night shift for staff",

  // Leave
  "leave.read.own": "See your own leave",
  "leave.apply.own": "Apply for leave",
  "leave.read.any": "See everyone's leave",
  "leave.approve.any": "Approve or reject leave",
  "leave.policy.manage": "Change leave types and allowances",

  // Staff & devices
  "staff.read.any": "See the staff list and profiles",
  "staff.manage": "Add, edit and deactivate staff",
  "devices.approve": "Approve staff phone changes",

  // Salary
  "salary.read.own": "See your own payslips",
  "salary.read.any": "See everyone's salary",
  "salary.run": "Calculate and adjust monthly salary",
  "salary.lock": "Lock a salary month",

  // Documents
  "documents.read.own": "See your own documents",
  "documents.upload.own": "Upload your own documents (reviewed by an admin)",
  "documents.manage": "Upload and delete staff documents",

  // Administration
  "holidays.manage": "Manage the holiday calendar",
  "settings.manage": "Change workplace settings and rules",
  "roles.manage": "Create roles and assign permissions",
  "audit.read": "See the activity log",
  "sessions.manage": "Sign users out of their devices",

  // Kiosk device
  "kiosk.display": "Show the entrance QR code",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: string): value is Permission {
  return value in PERMISSIONS;
}
