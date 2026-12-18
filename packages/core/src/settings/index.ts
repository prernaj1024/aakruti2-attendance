import { z } from "zod";

export type AuditEntry = {
  id: string;
  actor: { id: string; name: string } | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  /** The person the change was about, when known. */
  subject: string | null;
  before: unknown;
  after: unknown;
  ipAddress: string | null;
  createdAt: string;
};

export type AuditListResponse = { rows: AuditEntry[]; total: number; page: number; pageSize: number; actions: string[] };

export type KioskView = { id: string; name: string; email: string; activeSessions: number; lastSeenAt: string | null };

export const kioskCreateSchema = z.object({ name: z.string().trim().min(2, "invalid_name").max(60, "invalid_name") });

/** Returned once when a kiosk login is created or its password reset. */
export type KioskCredentials = { id: string; email: string; password: string };
