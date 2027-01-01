import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { materials } from "@/db/schema";
import { requireProfile, isAdminRole, getAccessibleLevels } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { uploadToR2 } from "@/lib/r2";
import {
  MAX_TOTAL_STORAGE_BYTES,
  validateMaterialInput,
} from "@/lib/materials-validation";
import { canUserAccessMaterial } from "@/lib/material-access";

export async function GET() {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const accessibleLevels = getAccessibleLevels(profile);
  const levelCond = inArray(materials.level, accessibleLevels);
  const cond = isAdminRole(profile.role)
    ? levelCond
    : and(
        levelCond,
        or(eq(materials.status, "approved"), eq(materials.userId, profile.clerkId))
      );

  const rows = await db
    .select()
    .from(materials)
    .where(cond)
    .orderBy(desc(materials.createdAt));

  const visibleRows = isAdminRole(profile.role)
    ? rows
    : rows.filter((row) => canUserAccessMaterial(row, profile));

  return NextResponse.json({ data: visibleRows });
}

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`mat-post:${profile.clerkId}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many uploads. Please wait." }, { status: 429 });
  }

  const formData = await req.formData();
  const file = formData.get("file") as File | null;
  const level = String(formData.get("level") || "");
  const course = String(formData.get("course") || "").trim();
  const code = String(formData.get("code") || "").trim();
  const title = String(formData.get("title") || "").trim();
  const type = String(formData.get("type") || "Past Question PDF");

  if (!file) {
    return NextResponse.json({ error: "Please attach a file to upload." }, { status: 400 });
  }

  const check = validateMaterialInput({
    level,
    course,
    title,
    fileName: file.name,
    fileSize: file.size,
    contentType: file.type,
  });
  if (check.error || !check.resolvedContentType) {
    return NextResponse.json({ error: check.error || "Invalid file." }, { status: 400 });
  }

  const db = getDb();
  const [usage] = await db
    .select({ totalBytes: sql<number>`coalesce(sum(${materials.fileSize}), 0)` })
    .from(materials);
  const currentTotal = Number(usage?.totalBytes || 0);
  if (currentTotal + file.size > MAX_TOTAL_STORAGE_BYTES) {
    return NextResponse.json(
      { error: "Archive storage quota reached. Please contact an Academic Admin." },
      { status: 507 }
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { key, publicUrl } = await uploadToR2({
      folder: "materials",
      userId: profile.clerkId,
      fileName: file.name,
      contentType: check.resolvedContentType,
      body: buffer,
    });

    const status = isAdminRole(profile.role) ? "approved" : "pending";
    const [created] = await db
      .insert(materials)
      .values({
        level,
        course,
        code,
        title,
        type,
        fileUrl: publicUrl,
        fileKey: key,
        fileName: file.name,
        fileSize: file.size,
        contentType: check.resolvedContentType,
        userId: profile.clerkId,
        status,
        reviewedBy: status === "approved" ? profile.clerkId : null,
        reviewedAt: status === "approved" ? new Date() : null,
      })
      .returning();

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error("[api/materials] Upload error:", err);
    return NextResponse.json(
      { error: "We could not complete your file upload right now — we are working on it." },
      { status: 500 }
    );
  }
}
