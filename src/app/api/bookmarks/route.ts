import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { bookmarks } from "@/db/schema";
import { requireProfile } from "@/lib/auth";

const toggleSchema = z.object({ questionId: z.number().int().positive() });

export async function GET() {
  const profile = await requireProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const rows = await db
    .select({ questionId: bookmarks.questionId })
    .from(bookmarks)
    .where(eq(bookmarks.userId, profile.clerkId));

  return NextResponse.json({ ids: rows.map((r) => r.questionId) });
}

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = toggleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid questionId" }, { status: 400 });

  const db = getDb();
  const existing = await db
    .select()
    .from(bookmarks)
    .where(
      and(
        eq(bookmarks.userId, profile.clerkId),
        eq(bookmarks.questionId, parsed.data.questionId)
      )
    )
    .limit(1);

  if (existing[0]) {
    await db.delete(bookmarks).where(eq(bookmarks.id, existing[0].id));
    return NextResponse.json({ bookmarked: false });
  }

  await db.insert(bookmarks).values({
    userId: profile.clerkId,
    questionId: parsed.data.questionId,
  });

  return NextResponse.json({ bookmarked: true });
}
