import { ALL_PERMISSIONS, type Permission } from "./permissions";

/**
 * Roles created on day one. They are stored in the database like any other
 * role; `isSystem` stops them from being deleted. New roles (e.g. a supervisor)
 * are added as data later — no code change needed.
 */
export const SYSTEM_ROLES = {
  admin: {
    name: "Admin",
    description: "Full access to everything",
    permissions: ALL_PERMISSIONS.filter((p) => p !== "attendance.check.self" && p !== "kiosk.display"),
  },
  staff: {
    name: "Staff",
    description: "Own attendance, leave, payslips and documents",
    permissions: [
      "attendance.check.self",
      "attendance.read.own",
      "attendance.correct.request",
      "nightshift.toggle.own",
      "leave.read.own",
      "leave.apply.own",
      "salary.read.own",
      "documents.read.own",
      "documents.upload.own",
    ],
  },
  kiosk: {
    name: "Kiosk",
    description: "Entrance tablet that shows the check-in QR code",
    permissions: ["kiosk.display"],
  },
} as const satisfies Record<string, { name: string; description: string; permissions: readonly Permission[] }>;

export type SystemRoleKey = keyof typeof SYSTEM_ROLES;
