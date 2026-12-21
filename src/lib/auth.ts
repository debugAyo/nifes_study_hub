import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { profiles, VALID_LEVELS, type Profile } from "@/db/schema";

function isSuperuserEmail(email: string): boolean {
  const raw = process.env.SUPERUSER_EMAILS || "";
  const list = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export function isAdminRole(role?: string | null): boolean {
  return role === "admin" || role === "superuser";
}

export function isSuperuserRole(role?: string | null): boolean {
  return role === "superuser";
}

export function getAccessibleLevels(profile: Profile): string[] {
  if (isAdminRole(profile.role)) {
    return [...VALID_LEVELS];
  }
  const set = new Set<string>([profile.level || "100"]);
  if (Array.isArray(profile.allowedLevels)) {
    profile.allowedLevels.forEach((l) => set.add(String(l)));
  }
  return Array.from(set);
}

export function canAccessLevel(profile: Profile, level: string): boolean {
  if (isAdminRole(profile.role)) return true;
  return getAccessibleLevels(profile).includes(String(level));
}

export async function requireProfile(): Promise<Profile | null> {
  const { userId } = await auth();
  if (!userId) return null;

  const db = getDb();
  const existing = await db
    .select()
    .from(profiles)
    .where(eq(profiles.clerkId, userId))
    .limit(1);

  if (existing[0]) {
    const prof = existing[0];
    // Auto-promote if email is in SUPERUSER_EMAILS
    if (prof.role !== "superuser" && isSuperuserEmail(prof.email)) {
      const [promoted] = await db
        .update(profiles)
        .set({ role: "superuser", updatedAt: new Date() })
        .where(eq(profiles.clerkId, userId))
        .returning();
      return promoted || prof;
    }
    return prof;
  }

  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const email =
    clerkUser.emailAddresses?.[0]?.emailAddress || `${userId}@scholar.local`;
  const fullName =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
    clerkUser.username ||
    email.split("@")[0] ||
    "Scholar";
  const avatarUrl = clerkUser.imageUrl || null;
  const role = isSuperuserEmail(email) ? "superuser" : "user";

  const [created] = await db
    .insert(profiles)
    .values({
      clerkId: userId,
      email,
      fullName,
      avatarUrl,
      level: "100",
      levelLocked: role === "superuser", // Regular scholars pick their level on first visit
      role,
    })
    .onConflictDoNothing()
    .returning();

  if (created) return created;

  const [fallback] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.clerkId, userId))
    .limit(1);

  return fallback || null;
}
