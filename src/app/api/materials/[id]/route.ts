import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { materials } from "@/db/schema";
import { requireProfile, isAdminRole } from "@/lib/auth";
import { deleteFromR2 } from "@/lib/r2";

const patchMaterialSchema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  accessMode: z
    .enum(["all", "admin_only", "restricted_block", "restricted_allow"])
    .optional(),
  restrictedUserIds: z.array(z.string().trim().min(1).max(160)).max(200).optional(),
  title: z.string().trim().min(2).max(200).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isAdminRole(profile.role)) {
    return NextResponse.json(
      { error: "Admin privileges are required to modify material access." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const materialId = Number(id);
  if (!Number.isInteger(materialId) || materialId <= 0) {
    return NextResponse.json({ error: "Invalid material identifier." }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchMaterialSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid material update payload." },
      { status: 400 }
    );
  }

  const updates: Partial<typeof materials.$inferInsert> = {};
  if (parsed.data.status !== undefined) {
    updates.status = parsed.data.status;
    updates.reviewedBy = profile.clerkId;
    updates.reviewedAt = new Date();
  }
  if (parsed.data.accessMode !== undefined) {
    updates.accessMode = parsed.data.accessMode;
  }
  if (parsed.data.restrictedUserIds !== undefined) {
    // Deduplicate and normalize entries
    updates.restrictedUserIds = Array.from(
      new Set(parsed.data.restrictedUserIds.map((v) => v.trim()).filter(Boolean))
    );
  }
  if (parsed.data.title !== undefined) {
    updates.title = parsed.data.title;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No changes provided." }, { status: 400 });
  }

  const db = getDb();
  const [updated] = await db
    .update(materials)
    .set(updates)
    .where(eq(materials.id, materialId))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Material not found." }, { status: 404 });
  }

  return NextResponse.json({ data: updated });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const materialId = Number(id);
  if (!Number.isInteger(materialId) || materialId <= 0) {
    return NextResponse.json({ error: "Invalid material identifier." }, { status: 400 });
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(materials)
    .where(eq(materials.id, materialId))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "Material not found." }, { status: 404 });
  }

  const isAdmin = isAdminRole(profile.role);
  const isOwnerPending = existing.userId === profile.clerkId && existing.status === "pending";

  if (!isAdmin && !isOwnerPending) {
    return NextResponse.json(
      { error: "Only Admins can permanently delete published materials." },
      { status: 403 }
    );
  }

  // Delete from object storage first (non-fatal if already removed)
  if (existing.fileKey) {
    try {
      await deleteFromR2(existing.fileKey);
    } catch (err) {
      console.error("[api/materials/[id]] Storage delete warning:", err);
    }
  }

  await db.delete(materials).where(eq(materials.id, materialId));

  return NextResponse.json({ deleted: true, id: materialId });
}
