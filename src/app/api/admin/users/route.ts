export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { clerkClient, createClerkClient } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { profiles, quizSessions, VALID_LEVELS, VALID_ROLES } from "@/db/schema";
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

const updateUserSchema = z
  .object({
    clerkId: z.string().min(1),
    role: z.enum(VALID_ROLES).optional(),
    level: z.enum(VALID_LEVELS).optional(),
  })
  .refine((data) => Boolean(data.role || data.level), {
    message: "Provide role or level to update.",
  });

export async function GET() {
  const profile = await requireProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = getDb();
  const [dbRows, allSessions] = await Promise.all([
    db.select().from(profiles).orderBy(desc(profiles.createdAt)),
    db
      .select({
        userId: quizSessions.userId,
        score: quizSessions.score,
        total: quizSessions.total,
        createdAt: quizSessions.createdAt,
      })
      .from(quizSessions)
      .catch(() => []),
  ]);

  const sessionStatsMap = new Map<
    string,
    { count: number; pctSum: number; lastAt: string | null }
  >();
  for (const s of allSessions) {
    if (!s.userId) continue;
    const prev = sessionStatsMap.get(s.userId) || { count: 0, pctSum: 0, lastAt: null };
    prev.count += 1;
    prev.pctSum += (s.score / Math.max(1, s.total)) * 100;
    const iso = s.createdAt ? new Date(s.createdAt).toISOString() : null;
    if (iso && (!prev.lastAt || iso > prev.lastAt)) prev.lastAt = iso;
    sessionStatsMap.set(s.userId, prev);
  }

  const attachActivity = (rows: typeof dbRows) =>
    rows.map((row) => {
      const act = (row.studyActivity || {}) as {
        activeDates?: string[];
        recentItems?: Array<{ openedAt?: string }>;
      };
      const dates = Array.isArray(act.activeDates) ? act.activeDates : [];
      const recent = Array.isArray(act.recentItems) ? act.recentItems : [];
      const lastDate = dates.length > 0 ? [...dates].sort().pop() || null : null;
      const ss = sessionStatsMap.get(row.clerkId);
      return {
        ...row,
        cbtCount: ss?.count || 0,
        cbtAvgPct: ss && ss.count > 0 ? Math.round(ss.pctSum / ss.count) : null,
        openedCount: recent.length,
        lastActiveDate: lastDate,
      };
    });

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
          username: cu.username || null,
          fullName: clerkName,
          avatarUrl: cu.imageUrl || null,
          department: "",
          level: "100",
          levelLocked: false,
          role: allEmails.some(isSuperuserEmail) ? "superuser" : "user",
          allowedLevels: [],
          hasPassword: Boolean(cu.passwordEnabled),
          onboarded: false,
          welcomeEmailSent: false,
          lastFocusPingAt: null,
          studyActivity: { activeDates: [], recentItems: [] },
          createdAt: new Date(cu.createdAt),
          updatedAt: new Date(cu.updatedAt),
        });
      }
    }

    merged.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return NextResponse.json(
      { data: attachActivity(merged) },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("[admin/users] Clerk directory merge failed:", err);
    return NextResponse.json(
      { data: attachActivity(dbRows) },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const profile = await requireProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user update payload" }, { status: 400 });
  }

  const { clerkId, role, level } = parsed.data;

  if (role !== undefined) {
    if (!isSuperuserRole(profile.role)) {
      return NextResponse.json(
        { error: "Executive Superuser privileges required to change roles." },
        { status: 403 }
      );
    }
    if (clerkId === profile.clerkId) {
      return NextResponse.json(
        { error: "You cannot change your own Superuser role." },
        { status: 400 }
      );
    }
  }

  const updates: Partial<typeof profiles.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (role !== undefined) updates.role = role;
  if (level !== undefined) {
    updates.level = level;
    updates.levelLocked = true;
  }

  const db = getDb();
  const [updated] = await db
    .update(profiles)
    .set(updates)
    .where(eq(profiles.clerkId, clerkId))
    .returning();

  if (updated) {
    return NextResponse.json({ data: updated });
  }

  // Hydrate and insert if Clerk user has not created a Postgres profile row yet
  try {
    const client = await getClerkBackendClient();
    const cu = await client.users.getUser(clerkId);
    const email =
      cu.primaryEmailAddress?.emailAddress ||
      cu.emailAddresses?.[0]?.emailAddress ||
      `${cu.id}@scholar.local`;
    const fullName =
      [cu.firstName, cu.lastName].filter(Boolean).join(" ") ||
      cu.username ||
      email.split("@")[0] ||
      "Scholar";
    const resolvedRole =
      role || (isSuperuserEmail(email) ? "superuser" : "user");
    const resolvedLevel = level || "100";

    const [inserted] = await db
      .insert(profiles)
      .values({
        clerkId: cu.id,
        email,
        fullName,
        avatarUrl: cu.imageUrl || null,
        level: resolvedLevel,
        levelLocked: Boolean(level) || resolvedRole !== "user",
        role: resolvedRole,
      })
      .returning();

    return NextResponse.json({ data: inserted });
  } catch {
    return NextResponse.json({ error: "User record not found" }, { status: 404 });
  }
}
