import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { materials, VALID_LEVELS } from "@/db/schema";
import { requireProfile, isAdminRole, getAccessibleLevels } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { uploadToR2 } from "@/lib/r2";

// Hard 8 GB total-storage cap (2 GB safety buffer under Cloudflare R2's 10 GB free tier)
const MAX_TOTAL_STORAGE_BYTES = 8 * 1024 * 1024 * 1024;

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
]);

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

  return NextResponse.json({ data: rows });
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

  if (!file || !course || !title || !VALID_LEVELS.includes(level as (typeof VALID_LEVELS)[number])) {
    return NextResponse.json({ error: "Please fill all required fields and attach a file." }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "File exceeds 10MB limit." }, { status: 400 });
  }
  if (file.type && !ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "Unsupported file format." }, { status: 400 });
  }

  const db = getDb();
  const [usage] = await db
    .select({ totalBytes: sql<number>`coalesce(sum(${materials.fileSize}), 0)` })
    .from(materials);
  const currentTotal = Number(usage?.totalBytes || 0);
  if (currentTotal + file.size > MAX_TOTAL_STORAGE_BYTES) {
    return NextResponse.json(
      { error: "Archive storage quota (8 GB free-tier cap) reached. Contact an Admin." },
      { status: 507 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const { key, publicUrl } = await uploadToR2({
    folder: "materials",
    userId: profile.clerkId,
    fileName: file.name,
    contentType: file.type || "application/octet-stream",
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
      contentType: file.type || "application/octet-stream",
      userId: profile.clerkId,
      status,
      reviewedBy: status === "approved" ? profile.clerkId : null,
      reviewedAt: status === "approved" ? new Date() : null,
    })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
