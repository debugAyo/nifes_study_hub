import { NextRequest, NextResponse } from "next/server";
import { eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { requireProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

async function countActiveFocusers(): Promise<number> {
  const db = getDb();
  const cutoff = new Date(Date.now() - 2 * 60 * 1000);
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(profiles)
    .where(gte(profiles.lastFocusPingAt, cutoff));
  return Number(row?.count || 0);
}

export async function GET() {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const activeCount = await countActiveFocusers();
  return NextResponse.json(
    { activeCount },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const active = body?.active !== false;

  const db = getDb();
  await db
    .update(profiles)
    .set({
      lastFocusPingAt: active ? new Date() : null,
    })
    .where(eq(profiles.clerkId, profile.clerkId));

  const activeCount = await countActiveFocusers();
  return NextResponse.json(
    { activeCount },
    { headers: { "Cache-Control": "no-store" } }
  );
}
