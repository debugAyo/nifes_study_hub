import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { questions, materials, levelRequests, profiles } from "@/db/schema";
import { requireProfile, isAdminRole } from "@/lib/auth";

const actionSchema = z.object({
  entity: z.enum(["questions", "materials", "level_requests"]),
  id: z.number().int().positive(),
  decision: z.enum(["approved", "rejected"]),
});

export async function GET() {
  const profile = await requireProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = getDb();
  const [pendingQuestions, pendingMaterials, pendingLevelRequests] = await Promise.all([
    db.select().from(questions).where(eq(questions.status, "pending")).orderBy(desc(questions.createdAt)),
    db.select().from(materials).where(eq(materials.status, "pending")).orderBy(desc(materials.createdAt)),
    db.select().from(levelRequests).where(eq(levelRequests.status, "pending")).orderBy(desc(levelRequests.createdAt)),
  ]);

  return NextResponse.json({
    pendingQuestions,
    pendingMaterials,
    pendingLevelRequests,
  });
}

export async function PATCH(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid moderation action" }, { status: 400 });

  const { entity, id, decision } = parsed.data;
  const db = getDb();

  if (entity === "questions") {
    await db
      .update(questions)
      .set({ status: decision, reviewedBy: profile.clerkId, reviewedAt: new Date() })
      .where(eq(questions.id, id));
  } else if (entity === "materials") {
    await db
      .update(materials)
      .set({ status: decision, reviewedBy: profile.clerkId, reviewedAt: new Date() })
      .where(eq(materials.id, id));
  } else if (entity === "level_requests") {
    const [reqRow] = await db
      .update(levelRequests)
      .set({ status: decision, reviewedBy: profile.clerkId, reviewedAt: new Date() })
      .where(eq(levelRequests.id, id))
      .returning();

    if (reqRow && decision === "approved") {
      await db
        .update(profiles)
        .set({ level: reqRow.requestedLevel, levelLocked: true, updatedAt: new Date() })
        .where(eq(profiles.clerkId, reqRow.userId));
    }
  }

  return NextResponse.json({ success: true });
}
