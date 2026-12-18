import "server-only";
import { randomUUID } from "node:crypto";
import {
  DOCUMENT_CATEGORIES,
  DOCUMENT_MAX_BYTES,
  DOCUMENT_MIME_TYPES,
  type DocumentCategory,
  type DocumentPeopleResponse,
  type DocumentView,
} from "@aakruti/core/documents";
import { db, type Document } from "@aakruti/db";
import { notify, notifyAdmins } from "@aakruti/server";
import { audit, staffOfWorkplace, staffWhere, workplaceIdOf } from "@/lib/server/context";
import { AppError } from "@/lib/server/errors";
import { storage } from "@/lib/server/storage";

const view = (d: Document): DocumentView => ({
  id: d.id,
  title: d.title,
  category: d.category as DocumentCategory,
  fileName: d.fileName,
  mimeType: d.mimeType,
  sizeBytes: d.sizeBytes,
  status: d.status,
  reviewNote: d.reviewNote,
  createdAt: d.createdAt.toISOString(),
});

/** Staff: their own documents. Admin: any staff member's in the workshop. */
export async function listDocuments(viewer: { userId: string; isAdmin: boolean }, staffId: string): Promise<DocumentView[]> {
  if (!viewer.isAdmin && viewer.userId !== staffId) throw new AppError("not_found", 404);
  if (viewer.isAdmin) await staffOfWorkplace(await workplaceIdOf(viewer.userId), staffId);
  const rows = await db.document.findMany({ where: { userId: staffId }, orderBy: { createdAt: "desc" } });
  return rows.map(view);
}

/**
 * Admin Documents section: staff grouped by person, with document titles only
 * (files open after choosing the person). "review" = people with documents waiting.
 */
export async function documentPeople(adminId: string, params: { filter: "review" | "with" | "all"; q: string }): Promise<DocumentPeopleResponse> {
  const workplaceId = await workplaceIdOf(adminId);
  const people = await db.user.findMany({
    where: {
      AND: [
        staffWhere(workplaceId),
        { status: "ACTIVE" },
        params.q ? { name: { contains: params.q, mode: "insensitive" } } : {},
      ],
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      designation: true,
      documents: { orderBy: { createdAt: "desc" }, select: { id: true, title: true, status: true } },
    },
  });
  const rows = people.map((p) => ({
    userId: p.id,
    name: p.name,
    designation: p.designation,
    pending: p.documents.filter((d) => d.status === "PENDING").length,
    documents: p.documents,
  }));
  const counts = {
    pending: rows.reduce((n, r) => n + r.pending, 0),
    withDocuments: rows.filter((r) => r.documents.length > 0).length,
    all: rows.length,
  };
  const filtered = rows
    .filter((r) => (params.filter === "review" ? r.pending > 0 : params.filter === "with" ? r.documents.length > 0 : true))
    // People waiting for review first.
    .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name));
  return { people: filtered, counts };
}

type UploadInput = { title: string; category: string; file: File };

/** Admin uploads for a staff member: approved straight away. */
export async function uploadDocument(adminId: string, staffId: string, input: UploadInput, ip: string | null): Promise<DocumentView> {
  const workplaceId = await workplaceIdOf(adminId);
  await staffOfWorkplace(workplaceId, staffId);
  return store(adminId, staffId, input, "APPROVED", ip);
}

/**
 * Staff upload their own document; it waits for the admin to approve or reject.
 * `replaces` = a rejected document this one replaces (it is removed).
 */
export async function uploadOwnDocument(userId: string, input: UploadInput & { replaces?: string }, ip: string | null): Promise<DocumentView> {
  const workplaceId = await workplaceIdOf(userId);
  const old = input.replaces ? await db.document.findFirst({ where: { id: input.replaces, userId, status: { not: "APPROVED" } } }) : null;
  if (input.replaces && !old) throw new AppError("not_found", 404);
  const doc = await store(userId, userId, { ...input, title: input.title || old?.title || "", category: input.category || old?.category || "other" }, "PENDING", ip);
  if (old) {
    await db.document.delete({ where: { id: old.id } });
    await storage.remove(old.storageKey);
  }
  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true } });
  await notifyAdmins(workplaceId, "document_uploaded", { name: user.name, title: doc.title }, { href: `/admin/staff/${userId}` });
  return doc;
}

async function store(actorId: string, staffId: string, input: UploadInput, status: "APPROVED" | "PENDING", ip: string | null): Promise<DocumentView> {
  const { file } = input;
  if (!(DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) throw new AppError("file_type", 422);
  if (file.size === 0 || file.size > DOCUMENT_MAX_BYTES) throw new AppError("file_size", 422, { mb: DOCUMENT_MAX_BYTES / 1024 / 1024 });
  const category = (DOCUMENT_CATEGORIES as readonly string[]).includes(input.category) ? input.category : "other";
  const title = input.title.trim().slice(0, 80) || file.name.slice(0, 80);

  const key = `documents/${staffId}/${randomUUID()}`;
  await storage.put(key, new Uint8Array(await file.arrayBuffer()));
  const doc = await db.document.create({
    data: {
      userId: staffId,
      title,
      category,
      fileName: file.name.slice(0, 120),
      mimeType: file.type,
      sizeBytes: file.size,
      storageKey: key,
      uploadedById: actorId,
      status,
    },
  });
  await audit({ actorId, action: "document.upload", entityType: "document", entityId: doc.id, after: { userId: staffId, title, category, status }, ipAddress: ip });
  return view(doc);
}

/** Admin approves or rejects a document. A rejected one asks the staff member to upload a new one. */
export async function reviewDocument(adminId: string, id: string, approve: boolean, note: string, ip: string | null): Promise<DocumentView> {
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) throw new AppError("not_found", 404);
  await staffOfWorkplace(await workplaceIdOf(adminId), doc.userId);
  const updated = await db.document.update({
    where: { id },
    data: { status: approve ? "APPROVED" : "REJECTED", reviewNote: note || null, reviewedById: adminId, reviewedAt: new Date() },
  });
  await notify(doc.userId, approve ? "document_approved" : "document_rejected", { title: doc.title, note: note || "" }, { href: "/documents" });
  await audit({ actorId: adminId, action: approve ? "document.approve" : "document.reject", entityType: "document", entityId: id, after: { userId: doc.userId, note }, ipAddress: ip });
  return view(updated);
}

export async function readDocument(viewer: { userId: string; isAdmin: boolean }, id: string) {
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) throw new AppError("not_found", 404);
  if (viewer.isAdmin) await staffOfWorkplace(await workplaceIdOf(viewer.userId), doc.userId);
  else if (doc.userId !== viewer.userId) throw new AppError("not_found", 404);
  return { doc, data: await storage.get(doc.storageKey) };
}

export async function deleteDocument(adminId: string, id: string, ip: string | null) {
  const doc = await db.document.findUnique({ where: { id } });
  if (!doc) throw new AppError("not_found", 404);
  await staffOfWorkplace(await workplaceIdOf(adminId), doc.userId);
  await db.document.delete({ where: { id } });
  await storage.remove(doc.storageKey);
  await audit({ actorId: adminId, action: "document.delete", entityType: "document", entityId: id, before: { userId: doc.userId, title: doc.title }, ipAddress: ip });
}
