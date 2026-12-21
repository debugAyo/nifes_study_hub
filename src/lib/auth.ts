import { auth, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { profiles, VALID_LEVELS, type Profile } from "@/db/schema";
import { sendWelcomeEmail } from "@/lib/email";

function parseSuperuserEmails(): string[] {
  const raw = (process.env.SUPERUSER_EMAILS || "").replace(/^["']|["']$/g, "");
  return raw
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isSuperuserEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return parseSuperuserEmails().includes(normalized);
}

type ClerkUserLike = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

function extractClerkEmails(clerkUser: ClerkUserLike): {
  primaryEmail: string | null;
  allEmails: string[];
} {
  const entries = clerkUser.emailAddresses || [];
  const primaryFromObj = clerkUser.primaryEmailAddress?.emailAddress?.trim() || null;
  const primaryFromId =
    entries.find((e) => e.id === clerkUser.primaryEmailAddressId)?.emailAddress?.trim() || null;
  const verified =
    entries.find((e) => e.verification?.status === "verified")?.emailAddress?.trim() || null;
  const first = entries[0]?.emailAddress?.trim() || null;

  const allEmails = Array.from(
    new Set(
      [primaryFromObj, primaryFromId, ...entries.map((e) => e.emailAddress?.trim())]
        .filter((e): e is string => Boolean(e))
        .map((e) => e.toLowerCase())
    )
  );

  // Prefer an email matching SUPERUSER_EMAILS if present so promotion is sticky in DB
  const superuserMatch = allEmails.find((e) => isSuperuserEmail(e)) || null;
  const primaryEmail =
    superuserMatch || primaryFromObj || primaryFromId || verified || first || null;

  return { primaryEmail, allEmails };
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

export async function requireProfile(options?: {
  syncClerk?: boolean;
}): Promise<Profile | null> {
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
    const needsClerkRepair =
      Boolean(options?.syncClerk) ||
      !prof.email ||
      prof.email.endsWith("@scholar.local") ||
      !prof.email.includes("@");

    if (prof.role !== "superuser" && isSuperuserEmail(prof.email)) {
      const [promoted] = await db
        .update(profiles)
        .set({ role: "superuser", levelLocked: true, updatedAt: new Date() })
        .where(eq(profiles.clerkId, userId))
        .returning();
      return promoted || prof;
    }

    if (needsClerkRepair) {
      const clerkUser = await currentUser().catch(() => null);
      if (clerkUser) {
        const { primaryEmail, allEmails } = extractClerkEmails(clerkUser);
        const shouldPromote =
          prof.role !== "superuser" &&
          (isSuperuserEmail(prof.email) || allEmails.some(isSuperuserEmail));

        const repairedEmail =
          primaryEmail &&
          (prof.email.endsWith("@scholar.local") ||
            !prof.email.includes("@") ||
            shouldPromote)
            ? primaryEmail
            : prof.email;

        const clerkName =
          [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
          clerkUser.username ||
          null;

        const updates: Partial<typeof profiles.$inferInsert> = {};
        if (repairedEmail && repairedEmail !== prof.email) {
          updates.email = repairedEmail;
        }
        if (shouldPromote) {
          updates.role = "superuser";
          updates.levelLocked = true;
        }
        if ((!prof.fullName || prof.fullName === "Scholar") && clerkName) {
          updates.fullName = clerkName;
        }
        if (!prof.avatarUrl && clerkUser.imageUrl) {
          updates.avatarUrl = clerkUser.imageUrl;
        }

        if (Object.keys(updates).length > 0) {
          updates.updatedAt = new Date();
          const [synced] = await db
            .update(profiles)
            .set(updates)
            .where(eq(profiles.clerkId, userId))
            .returning();
          if (synced) return synced;
        }
      }
    }

    return prof;
  }

  const clerkUser = await currentUser();
  if (!clerkUser) return null;

  const { primaryEmail, allEmails } = extractClerkEmails(clerkUser);
  const email = primaryEmail || `${userId}@scholar.local`;
  const fullName =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
    clerkUser.username ||
    email.split("@")[0] ||
    "Scholar";
  const avatarUrl = clerkUser.imageUrl || null;
  const role =
    allEmails.some(isSuperuserEmail) || isSuperuserEmail(email)
      ? "superuser"
      : "user";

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

  if (created) {
    if (email.includes("@") && !email.endsWith("@scholar.local")) {
      try {
        const result = await sendWelcomeEmail({
          to: email,
          fullName,
          level: created.level,
        });
        if (result.sent) {
          await db
            .update(profiles)
            .set({ welcomeEmailSent: true })
            .where(eq(profiles.clerkId, userId));
        }
      } catch (err) {
        console.error("[auth] Welcome email error:", err);
      }
    }
    return created;
  }

  const [fallback] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.clerkId, userId))
    .limit(1);

  return fallback || null;
}
