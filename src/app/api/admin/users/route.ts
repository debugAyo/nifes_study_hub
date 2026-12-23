import { NextRequest, NextResponse } from "next/server";
import { clerkClient, createClerkClient } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { profiles, VALID_ROLES } from "@/db/schema";
import {
  requireProfile,
  getCleanClerkSecretKey,
  isAdminRole,
  isSuperuserRole,
  isSuperuserEmail,
} from "@/lib/auth";

async function getClerkBackendClient() {
  const secretKey = getCleanClerkSecretKey();
  if (secretKey) {
    return createClerkClient({ secretKey });
  }
  return clerkClient();
}

const roleSchema = z.object({
  clerkId: z.string().min(1),
  role: z.enum(VALID_ROLES),
});

export async function GET() {
  const profile = await requireProfile({ syncClerk: true });
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = getDb();
  const dbRows = await db.select().from(profiles).orderBy(desc(profiles.createdAt));

  // Merge live Clerk user directory so admins always see every signed-up user + verified email
  try {
    const client = await getClerkBackendClient();
    const clerkList = await client.users.getUserList({ limit: 100 });
    const clerkUsers = clerkList.data || [];

    const byId = new Map(dbRows.map((row) => [row.clerkId, row]));
    const merged = [...dbRows];

    for (const cu of clerkUsers) {
      const primaryEmail =
        cu.primaryEmailAddress?.emailAddress ||
        cu.emailAddresses?.[0]?.emailAddress ||
        "";
      const allEmails = (cu.emailAddresses || []).map((e) => e.emailAddress.toLowerCase());
      const clerkName =
        [cu.firstName, cu.lastName].filter(Boolean).join(" ") ||
        cu.username ||
        primaryEmail.split("@")[0] ||
        "Scholar";

      const existing = byId.get(cu.id);
      if (existing) {
        if (
          (!existing.email || existing.email.endsWith("@scholar.local")) &&
          primaryEmail
        ) {
          existing.email = primaryEmail;
        }
        if (existing.role !== "superuser" && allEmails.some(isSuperuserEmail)) {
          existing.role = "superuser";
        }
      } else {
        merged.push({
          clerkId: cu.id,
          email: primaryEmail || `${cu.id}@scholar.local`,
          fullName: clerkName,
          avatarUrl: cu.imageUrl || null,
          department: "",
          level: "100",
          levelLocked: false,
          role: allEmails.some(isSuperuserEmail) ? "superuser" : "user",
          allowedLevels: [],
          welcomeEmailSent: false,
          createdAt: new Date(cu.createdAt),
          updatedAt: new Date(cu.updatedAt),
        });
      }
    }

    merged.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return NextResponse.json({ data: merged });
  } catch (err) {
    console.error("[admin/users] Clerk directory merge failed:", err);
    return NextResponse.json({ data: dbRows });
  }
}

export async function PATCH(req: NextRequest) {
  const profile = await requireProfile({ syncClerk: true });
  if (!profile || !isSuperuserRole(profile.role)) {
    return NextResponse.json(
      { error: "Executive Superuser privileges required" },
      { status: 403 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = roleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid role update" }, { status: 400 });
  }

  if (parsed.data.clerkId === profile.clerkId) {
    return NextResponse.json(
      { error: "You cannot change your own role." },
      { status: 400 }
    );
  }

  const db = getDb();
  const [updated] = await db
    .update(profiles)
    .set({ role: parsed.data.role, updatedAt: new Date() })
    .where(eq(profiles.clerkId, parsed.data.clerkId))
    .returning();

  if (updated) {
    return NextResponse.json({ data: updated });
  }

  // If the Clerk user hasn't created a Postgres row yet, hydrate and upsert it now
  try {
    const client = await getClerkBackendClient();
    const cu = await client.users.getUser(parsed.data.clerkId);
    const email =
      cu.primaryEmailAddress?.emailAddress ||
      cu.emailAddresses?.[0]?.emailAddress ||
      `${cu.id}@scholar.local`;
    const fullName =
      [cu.firstName, cu.lastName].filter(Boolean).join(" ") ||
      cu.username ||
      email.split("@")[0] ||
      "Scholar";

    const [inserted] = await db
      .insert(profiles)
      .values({
        clerkId: cu.id,
        email,
        fullName,
        avatarUrl: cu.imageUrl || null,
        level: "100",
        levelLocked: parsed.data.role !== "user",
        role: parsed.data.role,
      })
      .returning();

    return NextResponse.json({ data: inserted });
  } catch {
    return NextResponse.json({ error: "User record not found" }, { status: 404 });
  }
}
