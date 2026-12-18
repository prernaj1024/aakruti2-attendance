import { NextResponse } from "next/server";
import { db } from "@aakruti/db";
import { authed } from "@/lib/server/http";

/** GET /api/v1/roles — roles with their permissions. Requires `roles.manage`. */
export const GET = authed({ permission: "roles.manage" }, async () => {
  const roles = await db.role.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      key: true,
      name: true,
      description: true,
      isSystem: true,
      permissions: { select: { permission: { select: { key: true } } } },
      _count: { select: { users: true } },
    },
  });
  return NextResponse.json({
    roles: roles.map((r) => ({
      key: r.key,
      name: r.name,
      description: r.description,
      isSystem: r.isSystem,
      userCount: r._count.users,
      permissions: r.permissions.map((p) => p.permission.key).sort(),
    })),
  });
});
