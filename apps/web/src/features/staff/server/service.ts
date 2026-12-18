import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { hash } from "@node-rs/argon2";
import QRCode from "qrcode";
import type {
  CreateStaffInput,
  LoginQrResponse,
  PinResponse,
  StaffDetail,
  StaffListItem,
  StaffListResponse,
  UpdateStaffInput,
} from "@aakruti/core/staff";
import { db, type Prisma } from "@aakruti/db";
import { dateColumn, dateString, todayWorkDate } from "@aakruti/server";
import { revokeAllSessions } from "@/features/auth/server/service";
import { hashToken } from "@/features/auth/server/tokens";
import { decryptSecret, encryptSecret } from "@/features/auth/server/totp";
import { AppError } from "@/lib/server/errors";

/**
 * A 4-digit PIN that isn't trivially guessable: no 1111, 1234, 4321 and the like.
 * Shown once to the admin; only its argon2 hash is stored.
 */
export function generatePin(): string {
  for (;;) {
    const pin = String(randomInt(0, 10_000)).padStart(4, "0");
    const d = pin.split("").map(Number);
    const allSame = d.every((x) => x === d[0]);
    const ascending = d.every((x, i) => i === 0 || x === (d[i - 1]! + 1) % 10);
    const descending = d.every((x, i) => i === 0 || x === (d[i - 1]! + 9) % 10);
    if (!allSame && !ascending && !descending) return pin;
  }
}

async function adminWorkplaceId(adminId: string): Promise<string> {
  const admin = await db.user.findUniqueOrThrow({ where: { id: adminId }, select: { workplaceId: true } });
  if (!admin.workplaceId) throw new AppError("not_assigned_to_workplace", 409);
  return admin.workplaceId;
}

const staffWhere = (workplaceId: string): Prisma.UserWhereInput => ({
  kind: "PERSON",
  workplaceId,
  roles: { some: { role: { key: "staff" } } },
});

/** A staff member in the admin's workshop, or 404. */
async function findStaff(adminId: string, staffId: string) {
  const workplaceId = await adminWorkplaceId(adminId);
  const user = await db.user.findFirst({ where: { id: staffId, ...staffWhere(workplaceId) } });
  if (!user) throw new AppError("not_found", 404);
  return user;
}

const PAGE_SIZE = 10;

export async function listStaff(
  adminId: string,
  params: { q: string; page: number; status: "all" | "active" | "inactive" | "pending_phone" },
): Promise<StaffListResponse> {
  const workplaceId = await adminWorkplaceId(adminId);
  const base = staffWhere(workplaceId);
  const q = params.q.trim();
  const search: Prisma.UserWhereInput = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { phone: { contains: q.replace(/\D/g, "") || q } },
          { designation: { contains: q, mode: "insensitive" } },
        ],
      }
    : {};
  const byStatus: Prisma.UserWhereInput =
    params.status === "active"
      ? { status: "ACTIVE" }
      : params.status === "inactive"
        ? { status: "INACTIVE" }
        : params.status === "pending_phone"
          ? { devices: { some: { status: "PENDING" } } }
          : {};
  const where: Prisma.UserWhereInput = { AND: [base, search, byStatus] };

  const [total, all, active, inactive, pendingPhones] = await Promise.all([
    db.user.count({ where }),
    db.user.count({ where: base }),
    db.user.count({ where: { AND: [base, { status: "ACTIVE" }] } }),
    db.user.count({ where: { AND: [base, { status: "INACTIVE" }] } }),
    db.user.count({ where: { AND: [base, { devices: { some: { status: "PENDING" } } }] } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(Math.max(1, params.page), pageCount);

  const users = await db.user.findMany({
    where,
    orderBy: [{ status: "asc" }, { name: "asc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: {
      id: true,
      name: true,
      phone: true,
      designation: true,
      status: true,
      joinedOn: true,
      devices: { select: { status: true } },
    },
  });

  const ids = users.map((u) => u.id);
  const day = dateColumn(todayWorkDate());
  const [sessions, leaves] = await Promise.all([
    db.attendanceSession.findMany({ where: { userId: { in: ids }, workDate: day }, select: { userId: true, checkInAt: true, checkOutAt: true } }),
    db.leaveRequest.findMany({
      where: { userId: { in: ids }, status: "APPROVED", startDate: { lte: day }, endDate: { gte: day } },
      select: { userId: true },
    }),
  ]);
  const todayOf = (userId: string): StaffListItem["today"] => {
    const s = sessions.find((x) => x.userId === userId);
    if (s) return s.checkOutAt ? { state: "out", at: s.checkOutAt.toISOString() } : { state: "in", at: s.checkInAt.toISOString() };
    return { state: leaves.some((l) => l.userId === userId) ? "leave" : "not_in", at: null };
  };

  const rows: StaffListItem[] = users.map((u) => ({
    id: u.id,
    name: u.name,
    phone: u.phone,
    designation: u.designation,
    status: u.status,
    joinedOn: u.joinedOn ? dateString(u.joinedOn) : null,
    phoneState: u.devices.some((d) => d.status === "PENDING")
      ? "pending"
      : u.devices.some((d) => d.status === "APPROVED")
        ? "registered"
        : "none",
    today: todayOf(u.id),
  }));

  return { rows, total, page, pageSize: PAGE_SIZE, counts: { all, active, inactive, pendingPhones } };
}

/** Every active staff member, for pickers (manual entry, adjustments). */
export async function staffOptions(adminId: string) {
  const workplaceId = await adminWorkplaceId(adminId);
  return db.user.findMany({
    where: { AND: [staffWhere(workplaceId), { status: "ACTIVE" }] },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function getStaff(adminId: string, staffId: string): Promise<StaffDetail> {
  const user = await findStaff(adminId, staffId);
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [devices, recent, monthRows, activeSessions] = await Promise.all([
    db.device.findMany({ where: { userId: staffId }, orderBy: { createdAt: "desc" } }),
    db.attendanceSession.findMany({ where: { userId: staffId }, orderBy: { workDate: "desc" }, take: 14 }),
    db.attendanceSession.findMany({ where: { userId: staffId, workDate: { gte: monthStart } }, select: { flags: true } }),
    db.session.count({ where: { userId: staffId, revokedAt: null, expiresAt: { gt: now } } }),
  ]);
  const count = (flag: string) => monthRows.filter((r) => r.flags.includes(flag)).length;

  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    designation: user.designation,
    status: user.status,
    joinedOn: user.joinedOn ? dateString(user.joinedOn) : null,
    salaryPaise: user.salaryPaise,
    createdAt: user.createdAt.toISOString(),
    activeSessions,
    devices: devices.map((d) => ({
      id: d.id,
      label: d.label,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
      lastUsedAt: d.lastUsedAt?.toISOString() ?? null,
    })),
    recent: recent.map((s) => ({
      workDate: dateString(s.workDate),
      checkInAt: s.checkInAt.toISOString(),
      checkOutAt: s.checkOutAt?.toISOString() ?? null,
      flags: s.flags,
      nightShift: s.nightShift,
    })),
    month: { present: monthRows.length, late: count("late"), earlyLeave: count("early_leave"), halfDay: count("half_day") },
  };
}

async function assertPhoneFree(phone: string, exceptUserId?: string) {
  const taken = await db.user.findFirst({ where: { phone, ...(exceptUserId ? { id: { not: exceptUserId } } : {}) } });
  if (taken) throw new AppError("phone_taken", 409);
}

export async function createStaff(adminId: string, input: CreateStaffInput, ip: string | null): Promise<PinResponse> {
  const workplaceId = await adminWorkplaceId(adminId);
  await assertPhoneFree(input.phone);
  const staffRole = await db.role.findUniqueOrThrow({ where: { key: "staff" } });
  const pin = generatePin();
  const user = await db.user.create({
    data: {
      name: input.name,
      phone: input.phone,
      designation: input.designation || null,
      joinedOn: input.joinedOn ? new Date(`${input.joinedOn}T00:00:00Z`) : null,
      salaryPaise: input.salaryRupees == null ? null : input.salaryRupees * 100,
      pinHash: await hash(pin),
      pinEnc: encryptSecret(pin),
      workplaceId,
      roles: { create: { roleId: staffRole.id } },
    },
  });
  await db.auditLog.create({
    data: {
      actorId: adminId,
      action: "staff.create",
      entityType: "user",
      entityId: user.id,
      after: { name: input.name, phone: input.phone, designation: input.designation || null },
      ipAddress: ip,
    },
  });
  return { id: user.id, pin };
}

export async function updateStaff(adminId: string, staffId: string, input: UpdateStaffInput, ip: string | null) {
  const before = await findStaff(adminId, staffId);
  if (input.phone && input.phone !== before.phone) await assertPhoneFree(input.phone, staffId);
  const data: Prisma.UserUpdateInput = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.designation !== undefined ? { designation: input.designation || null } : {}),
    ...(input.joinedOn !== undefined ? { joinedOn: input.joinedOn ? new Date(`${input.joinedOn}T00:00:00Z`) : null } : {}),
    ...(input.salaryRupees !== undefined ? { salaryPaise: input.salaryRupees === null ? null : input.salaryRupees * 100 } : {}),
  };
  const after = await db.user.update({ where: { id: staffId }, data });
  await db.auditLog.create({
    data: {
      actorId: adminId,
      action: "staff.update",
      entityType: "user",
      entityId: staffId,
      before: { name: before.name, phone: before.phone, designation: before.designation, salaryPaise: before.salaryPaise },
      after: { name: after.name, phone: after.phone, designation: after.designation, salaryPaise: after.salaryPaise },
      ipAddress: ip,
    },
  });
}

/** New PIN, shown once. Signs the person out everywhere so the old PIN's sessions end too. */
export async function resetPin(adminId: string, staffId: string, ip: string | null): Promise<PinResponse> {
  const user = await findStaff(adminId, staffId);
  const pin = generatePin();
  await db.user.update({ where: { id: staffId }, data: { pinHash: await hash(pin), pinEnc: encryptSecret(pin) } });
  // Lift this person's lockout so they can sign in with the new PIN straight away.
  if (user.phone) await db.loginAttempt.deleteMany({ where: { identifier: `phone:${user.phone}`, success: false } });
  await revokeAllSessions(staffId, "pin_reset", adminId, ip);
  await db.auditLog.create({ data: { actorId: adminId, action: "staff.pin_reset", entityType: "user", entityId: staffId, ipAddress: ip } });
  return { id: staffId, pin };
}

/** Deactivate (signs out everywhere, can't log in) or reactivate. History is kept. */
export async function setStaffStatus(adminId: string, staffId: string, active: boolean, ip: string | null) {
  await findStaff(adminId, staffId);
  await db.user.update({
    where: { id: staffId },
    data: { status: active ? "ACTIVE" : "INACTIVE", deactivatedAt: active ? null : new Date() },
  });
  if (!active) await revokeAllSessions(staffId, "deactivated", adminId, ip);
  await db.auditLog.create({
    data: { actorId: adminId, action: active ? "staff.reactivate" : "staff.deactivate", entityType: "user", entityId: staffId, ipAddress: ip },
  });
}

/**
 * Approve a phone: it becomes the ONLY registered phone (any other approved
 * phone is revoked). Revoke: the phone can no longer check in.
 */
export async function setDeviceStatus(adminId: string, deviceId: string, approve: boolean, ip: string | null) {
  const device = await db.device.findUnique({ where: { id: deviceId } });
  if (!device) throw new AppError("not_found", 404);
  await findStaff(adminId, device.userId);
  await db.$transaction([
    ...(approve
      ? [db.device.updateMany({ where: { userId: device.userId, status: "APPROVED", id: { not: deviceId } }, data: { status: "REVOKED" } })]
      : []),
    db.device.update({
      where: { id: deviceId },
      data: approve ? { status: "APPROVED", approvedAt: new Date(), approvedById: adminId } : { status: "REVOKED" },
    }),
    db.auditLog.create({
      data: {
        actorId: adminId,
        action: approve ? "device.approve" : "device.revoke",
        entityType: "device",
        entityId: deviceId,
        after: { userId: device.userId },
        ipAddress: ip,
      },
    }),
  ]);
}

/**
 * The staff member's current PIN, for the admin. PINs set before this was
 * possible aren't stored readably — reset once to make them viewable.
 * Every look-up is written to the activity log.
 */
export async function viewPin(adminId: string, staffId: string, ip: string | null): Promise<PinResponse> {
  const user = await findStaff(adminId, staffId);
  if (!user.pinEnc) throw new AppError("pin_not_viewable", 409);
  await db.auditLog.create({ data: { actorId: adminId, action: "staff.pin_view", entityType: "user", entityId: staffId, ipAddress: ip } });
  return { id: staffId, pin: decryptSecret(user.pinEnc) };
}

const LOGIN_QR_MINUTES = 5;

/** A one-time sign-in QR for this staff member (works once, for 5 minutes). */
export async function createLoginQr(adminId: string, staffId: string, ip: string | null): Promise<LoginQrResponse> {
  const user = await findStaff(adminId, staffId);
  if (user.status !== "ACTIVE") throw new AppError("staff_inactive", 409);
  const payload = `AAKL.${randomBytes(24).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + LOGIN_QR_MINUTES * 60_000);
  // Only one live code per person.
  await db.loginQrToken.deleteMany({ where: { userId: staffId, usedAt: null } });
  await db.loginQrToken.create({ data: { userId: staffId, tokenHash: hashToken(payload), expiresAt, createdById: adminId } });
  await db.auditLog.create({ data: { actorId: adminId, action: "staff.login_qr", entityType: "user", entityId: staffId, ipAddress: ip } });
  const qrSvg = await QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  return { payload, qrSvg, expiresAt: expiresAt.toISOString() };
}
