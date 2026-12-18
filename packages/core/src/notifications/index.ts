/** Notification types. Text is translated when shown (`notifications.<type>` in the i18n catalogue). */
export const NOTIFICATION_TYPES = [
  "leave_approved",
  "leave_rejected",
  "leave_requested",
  "correction_approved",
  "correction_rejected",
  "correction_requested",
  "auto_checkout",
  "night_reminder",
  "comp_off_earned",
  "comp_off_expiring",
  "comp_off_lapsed",
  "payslip_ready",
  "phone_pending",
  "document_uploaded",
  "document_approved",
  "document_rejected",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type NotificationView = {
  id: string;
  type: NotificationType;
  params: Record<string, string | number>;
  href: string | null;
  read: boolean;
  createdAt: string;
};

export type NotificationListResponse = { rows: NotificationView[]; unread: number };
