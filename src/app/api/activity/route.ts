import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { profiles } from "@/db/schema";
import { requireProfile } from "@/lib/auth";
import { mergeActivityItem, type StudyActivityData } from "@/lib/study-activity";

const postSchema = z.object({
  kind: z.enum(["file", "course", "cbt"]),
  id: z.number().int().positive().optional(),
  title: z.string().trim().min(1).max(200),
  course: z.string().trim().min(1).max(120),
  level: z.string().trim().min(1).max(16),
  badge: z.string().trim().max(24).optional(),
});

function normalizeActivity(raw: unknown): StudyActivityData {
  if (!raw || typeof raw !== "object") {
    return { activeDates: [], recentItems: [] };
  }
  const obj = raw as Partial<StudyActivityData>;
  return {
    activeDates: Array.isArray(obj.activeDates) ? obj.activeDates : [],
    dailyCounts:
      obj.dailyCounts && typeof obj.dailyCounts === "object"
        ? obj.dailyCounts
        : {},
    recentItems: Array.isArray(obj.recentItems) ? obj.recentItems : [],
  };
}

export async function GET() {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = normalizeActivity(profile.studyActivity);
  return NextResponse.json({ data });
}

export async function POST(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid activity payload." }, { status: 400 });
  }

  const current = normalizeActivity(profile.studyActivity);
  const next = mergeActivityItem(current, parsed.data);

  const db = getDb();
  await db
    .update(profiles)
    .set({ studyActivity: next, updatedAt: new Date() })
    .where(eq(profiles.clerkId, profile.clerkId));

  return NextResponse.json({ data: next });
}
