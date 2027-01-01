import { NextRequest, NextResponse } from "next/server";
import { createClerkClient } from "@clerk/nextjs/server";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSchemaColumns } from "@/db/ensure-schema";
import {
  profiles,
  questions,
  materials,
  levelRequests,
  bookmarks,
  quizSessions,
  VALID_LEVELS,
} from "@/db/schema";
import {
  requireProfile,
  requireProfileWithDiagnostics,
  isAdminRole,
  getCleanClerkSecretKey,
} from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { uploadToR2 } from "@/lib/r2";

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,24}$/;

const patchSchema = z.object({
  fullName: z.string().trim().min(1, "Full name cannot be empty.").max(120).optional(),
  username: z
    .string()
    .transform((v) =>
      v
        .trim()
        .replace(/^@+/, "")
        .replace(/\s+/g, "_")
        .toLowerCase()
    )
    .refine((v) => v === "" || USERNAME_REGEX.test(v), {
      message: "Username must be 3–24 characters using only letters, numbers, _, ., or - (or leave it blank).",
    })
    .optional(),
  department: z.string().trim().max(120).optional(),
  level: z.enum(VALID_LEVELS).optional(),
  avatarUrl: z.string().max(2048).nullable().optional(),
  onboarded: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  await ensureSchemaColumns();
  const forceSync = req.nextUrl.searchParams.get("sync") === "1";
  const { profile, errorReason } = await requireProfileWithDiagnostics({
    syncClerk: forceSync,
  });
  if (!profile) {
    return NextResponse.json({ error: errorReason || "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const [myQuestions, myMaterials, myLevelReqs] = await Promise.all([
    db
      .select()
      .from(questions)
      .where(eq(questions.userId, profile.clerkId))
      .orderBy(desc(questions.createdAt)),
    db
      .select()
      .from(materials)
      .where(eq(materials.userId, profile.clerkId))
      .orderBy(desc(materials.createdAt)),
    db
      .select()
      .from(levelRequests)
      .where(eq(levelRequests.userId, profile.clerkId))
      .orderBy(desc(levelRequests.createdAt)),
  ]);

  return NextResponse.json({
    profile,
    myQuestions,
    myMaterials,
    myLevelRequests: myLevelReqs,
  });
}

export async function PATCH(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`profile:${profile.clerkId}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many profile updates. Please wait a moment." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Please check your profile details and try again.";
    return NextResponse.json(
      { error: firstIssue, details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updates: Partial<typeof profiles.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName.trim();
  if (parsed.data.department !== undefined) updates.department = parsed.data.department.trim();
  if (parsed.data.avatarUrl !== undefined) updates.avatarUrl = parsed.data.avatarUrl;
  if (parsed.data.onboarded !== undefined) updates.onboarded = parsed.data.onboarded;

  const db = getDb();

  if (parsed.data.username !== undefined) {
    const cleanUser = parsed.data.username.trim().toLowerCase();
    if (cleanUser) {
      const taken = await db
        .select({ clerkId: profiles.clerkId })
        .from(profiles)
        .where(
          and(
            sql`lower(${profiles.username}) = ${cleanUser}`,
            ne(profiles.clerkId, profile.clerkId)
          )
        )
        .limit(1);
      if (taken[0]) {
        return NextResponse.json(
          { error: `Username "${cleanUser}" is already taken. Please choose another.` },
          { status: 409 }
        );
      }
      updates.username = cleanUser;
    }
  }

  // Server-enforced level lock:
  // - Admins/Superusers can change level anytime
  // - Regular scholars can ONLY set their level once during initial onboarding (!levelLocked)
  if (parsed.data.level !== undefined) {
    if (isAdminRole(profile.role)) {
      updates.level = parsed.data.level;
    } else if (!profile.levelLocked) {
      updates.level = parsed.data.level;
      updates.levelLocked = true;
    } else if (parsed.data.level !== profile.level) {
      return NextResponse.json(
        { error: "Your academic level is locked. Submit a Level Upgrade Request for Admin approval." },
        { status: 403 }
      );
    }
  }

  const [updated] = await db
    .update(profiles)
    .set(updates)
    .where(eq(profiles.clerkId, profile.clerkId))
    .returning();

  return NextResponse.json({ profile: updated });
}

export async function POST(req: NextRequest) {
  // Custom Avatar upload to Cloudflare R2 (<= 2MB, JPEG/PNG/WebP)
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`avatar:${profile.clerkId}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many avatar uploads. Please wait." }, { status: 429 });
  }

  const formData = await req.formData();
  const file = formData.get("avatar") as File | null;
  if (!file) {
    return NextResponse.json({ error: "No avatar file provided." }, { status: 400 });
  }

  const validTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!validTypes.includes(file.type)) {
    return NextResponse.json({ error: "Only JPG, PNG, and WebP images are supported." }, { status: 400 });
  }
  if (file.size > 2 * 1024 * 1024) {
    return NextResponse.json({ error: "Avatar file must be under 2MB." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const { publicUrl } = await uploadToR2({
    folder: "avatars",
    userId: profile.clerkId,
    fileName: file.name,
    contentType: file.type,
    body: buffer,
  });

  const db = getDb();
  const [updated] = await db
    .update(profiles)
    .set({ avatarUrl: publicUrl, updatedAt: new Date() })
    .where(eq(profiles.clerkId, profile.clerkId))
    .returning();

  return NextResponse.json({ profile: updated, avatarUrl: publicUrl });
}

export async function DELETE() {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (profile.role === "superuser") {
    return NextResponse.json(
      { error: "Executive Superuser accounts cannot be deleted from self-service settings." },
      { status: 403 }
    );
  }

  const db = getDb();
  await Promise.all([
    db.delete(bookmarks).where(eq(bookmarks.userId, profile.clerkId)).catch(() => null),
    db.delete(quizSessions).where(eq(quizSessions.userId, profile.clerkId)).catch(() => null),
    db.delete(levelRequests).where(eq(levelRequests.userId, profile.clerkId)).catch(() => null),
  ]);
  await db.delete(profiles).where(eq(profiles.clerkId, profile.clerkId));

  const secretKey = getCleanClerkSecretKey();
  if (secretKey) {
    const client = createClerkClient({ secretKey });
    await client.users.deleteUser(profile.clerkId).catch((err) => {
      console.error("[api/profile] Auth user delete warning:", err);
    });
  }

  return NextResponse.json({ deleted: true });
}
