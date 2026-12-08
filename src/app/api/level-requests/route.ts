import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { levelRequests, VALID_LEVELS } from "@/db/schema";
import { requireProfile } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";

const requestSchema = z.object({
  requestedLevel: z.enum(VALID_LEVELS),
  reason: z.string().min(3).max(400),
});

export async function GET() {
  const profile = await requireProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getDb();
  const rows = await db
    .select()
    .from(levelRequests)
    .where(eq(levelRequests.userId, profile.clerkId))
    .orderBy(desc(levelRequests.createdAt));

  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rl = checkRateLimit(`lvl-req:${profile.clerkId}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many level requests. Please wait." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Select a valid level and enter a brief reason." }, { status: 400 });
  }

  if (parsed.data.requestedLevel === profile.level) {
    return NextResponse.json({ error: `You are already in ${profile.level} Level.` }, { status: 400 });
  }

  const db = getDb();
  const [created] = await db
    .insert(levelRequests)
    .values({
      userId: profile.clerkId,
      fullName: profile.fullName,
      currentLevel: profile.level,
      requestedLevel: parsed.data.requestedLevel,
      reason: parsed.data.reason.trim(),
      status: "pending",
    })
    .returning();

  return NextResponse.json({ data: created }, { status: 201 });
}
