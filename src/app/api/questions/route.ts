import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { questions, VALID_LEVELS } from "@/db/schema";
import { requireProfile, isAdminRole, getAccessibleLevels, canAccessLevel } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

const createQuestionSchema = z.object({
  level: z.enum(VALID_LEVELS),
  course: z.string().min(2).max(140),
  code: z.string().max(32).optional().default(""),
  year: z.string().max(16).optional().default(""),
  topic: z.string().max(120).optional().default(""),
  type: z.enum(["Theory", "Calculation", "Essay", "MCQ"]).default("Theory"),
  question: z.string().min(5).max(5000),
  answer: z.string().max(8000).optional().default(""),
});

export async function GET(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`q-get:${profile.clerkId}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests. Please wait." }, { status: 429 });
  }

  const { searchParams } = new URL(req.url);
  const requestedLevel = searchParams.get("level");

  if (requestedLevel && !canAccessLevel(profile, requestedLevel)) {
    return NextResponse.json(
      { error: `${requestedLevel} Level archive requires Admin approval.` },
      { status: 403 }
    );
  }

  const db = getDb();
  const accessibleLevels = requestedLevel
    ? [requestedLevel]
    : getAccessibleLevels(profile);

  const levelCond = inArray(questions.level, accessibleLevels);
  const visibilityCond = isAdminRole(profile.role)
    ? levelCond
    : and(
        levelCond,
        or(eq(questions.status, "approved"), eq(questions.userId, profile.clerkId))
      );

  const rows = await db
    .select()
    .from(questions)
    .where(visibilityCond)
    .orderBy(desc(questions.createdAt));

  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(`q-post:${profile.clerkId}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many submissions. Please wait." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please fill all required question fields.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const status = isAdminRole(profile.role) ? "approved" : "pending";
  const db = getDb();
  const [created] = await db
    .insert(questions)
    .values({
      ...parsed.data,
      userId: profile.clerkId,
      status,
      reviewedBy: status === "approved" ? profile.clerkId : null,
      reviewedAt: status === "approved" ? new Date() : null,
    })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
