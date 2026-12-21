import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { profiles, VALID_ROLES } from "@/db/schema";
import { requireProfile, isAdminRole, isSuperuserRole } from "@/lib/auth";

const roleSchema = z.object({
  clerkId: z.string().min(1),
  role: z.enum(VALID_ROLES),
});

export async function GET() {
  const profile = await requireProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = getDb();
  const rows = await db.select().from(profiles).orderBy(desc(profiles.createdAt));
  return NextResponse.json({ data: rows });
}

export async function PATCH(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile || !isSuperuserRole(profile.role)) {
    return NextResponse.json({ error: "Executive Superuser privileges required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = roleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid role update" }, { status: 400 });

  if (parsed.data.clerkId === profile.clerkId) {
    return NextResponse.json({ error: "You cannot change your own role." }, { status: 400 });
  }

  const db = getDb();
  const [updated] = await db
    .update(profiles)
    .set({ role: parsed.data.role, updatedAt: new Date() })
    .where(eq(profiles.clerkId, parsed.data.clerkId))
    .returning();

  return NextResponse.json({ data: updated });
}
