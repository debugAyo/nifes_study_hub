import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { quizSessions } from "@/db/schema";
import { requireProfile } from "@/lib/auth";

const saveSessionSchema = z.object({
  matricNumber: z.string().max(64).optional().default(""),
  level: z.string().min(1).max(16),
  course: z.string().min(1).max(140),
  questionType: z.string().max(64).optional().default("Timed CBT"),
  score: z.number().int().min(0),
  total: z.number().int().min(1),
  missedData: z.array(z.unknown()).optional().default([]),
});

export async function GET() {
  const profile = await requireProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const rows = await db
    .select()
    .from(quizSessions)
    .where(eq(quizSessions.userId, profile.clerkId))
    .orderBy(desc(quizSessions.createdAt))
    .limit(10);

  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = saveSessionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid quiz session" }, { status: 400 });

  const db = getDb();
  const [created] = await db
    .insert(quizSessions)
    .values({ ...parsed.data, userId: profile.clerkId })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
