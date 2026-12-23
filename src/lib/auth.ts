import { headers } from "next/headers";
import { auth, createClerkClient, currentUser, verifyToken } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSchemaColumns } from "@/db/ensure-schema";
import { profiles, VALID_LEVELS, type Profile } from "@/db/schema";
import { sendWelcomeEmail } from "@/lib/email";

const BUILT_IN_SUPERUSER_EMAILS = ["aolajide704@gmail.com"];

export function getCleanClerkSecretKey(): string {
  let raw = (process.env.CLERK_SECRET_KEY || "").trim();
  if (raw.startsWith("CLERK_SECRET_KEY=")) {
    raw = raw.slice("CLERK_SECRET_KEY=".length).trim();
  }
  raw = raw.replace(/^["']+|["']+$/g, "").trim();
  return raw;
}

export function diagnoseClerkKeyConfig(): string | null {
  const pk = (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "")
    .trim()
    .replace(/^["']+|["']+$/g, "");
  const sk = getCleanClerkSecretKey();

  if (!sk) {
    return "Server configuration error: CLERK_SECRET_KEY is missing in Vercel Environment Variables.";
  }
  if (sk.includes("...") || sk.startsWith("#")) {
    return "Server configuration error: CLERK_SECRET_KEY in Vercel is masked (contains '...') or commented. Reveal the full sk_live_ key in Clerk -> API Keys, update Vercel, and redeploy.";
  }
  if (pk.startsWith("pk_live_") && sk.startsWith("sk_test_")) {
    return "Server key mismatch: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is Production (pk_live_), while CLERK_SECRET_KEY in Vercel is still Test (sk_test_). Update CLERK_SECRET_KEY in Vercel to your sk_live_ key and redeploy.";
  }
  if (pk.startsWith("pk_test_") && sk.startsWith("sk_live_")) {
    return "Server key mismatch: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is Test (pk_test_), while CLERK_SECRET_KEY in Vercel is Production (sk_live_). Make both keys match and redeploy.";
  }
  return null;
}

function parseSuperuserEmails(): string[] {
  const raw = (process.env.SUPERUSER_EMAILS || "").replace(/^["']|["']$/g, "");
  const fromEnv = raw
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Array.from(new Set([...BUILT_IN_SUPERUSER_EMAILS, ...fromEnv]));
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

async function resolveAuthenticatedUser(): Promise<{
  userId: string | null;
  jwtEmail: string | null;
  reason?: string;
}> {
  const keyDiag = diagnoseClerkKeyConfig();

  try {
    const authState = await auth();
    if (authState?.userId) {
      const claims = (authState.sessionClaims || {}) as Record<string, unknown>;
      const claimEmail =
        typeof claims.email === "string"
          ? claims.email
          : typeof claims.primary_email === "string"
          ? claims.primary_email
          : null;
      return { userId: authState.userId, jwtEmail: claimEmail };
    }
  } catch (err) {
    console.warn("[auth] clerkMiddleware auth() warning:", err);
  }

  // Fallback: cryptographically verify the Authorization Bearer JWT directly using sanitized secretKey
  try {
    const reqHeaders = await headers();
    const authHeader = reqHeaders.get("authorization") || reqHeaders.get("Authorization") || "";
    if (authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice("Bearer ".length).trim();
      const secretKey = getCleanClerkSecretKey();
      if (token && secretKey && !keyDiag) {
        const verified = (await verifyToken(token, {
          secretKey,
          clockSkewInMs: 60_000,
        })) as unknown as {
          sub?: string;
          email?: string;
          data?: { sub?: string; email?: string };
        };

        const sub = verified?.sub || verified?.data?.sub || null;
        const emailClaim = verified?.email || verified?.data?.email || null;
        if (sub) {
          return {
            userId: sub,
            jwtEmail: typeof emailClaim === "string" ? emailClaim : null,
          };
        }
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Token verification failed";
    console.error("[auth] Bearer verifyToken failed:", errMsg);
    if (keyDiag) {
      return { userId: null, jwtEmail: null, reason: keyDiag };
    }
    return {
      userId: null,
      jwtEmail: null,
      reason: `Session token verification failed (${errMsg}). Check that CLERK_SECRET_KEY in Vercel matches your current Clerk Production instance.`,
    };
  }

  return {
    userId: null,
    jwtEmail: null,
    reason: keyDiag || "Unauthorized — no active verified Clerk session token reached the server.",
  };
}

async function fetchClerkUserById(userId: string): Promise<ClerkUserLike | null> {
  const secretKey = getCleanClerkSecretKey();
  if (secretKey && !diagnoseClerkKeyConfig()) {
    try {
      const client = createClerkClient({ secretKey });
      const user = await client.users.getUser(userId);
      if (user) return user as unknown as ClerkUserLike;
    } catch (err) {
      console.error("[auth] createClerkClient.users.getUser failed:", err);
    }
  }
  return currentUser().catch(() => null);
}

export async function requireProfileWithDiagnostics(options?: {
  syncClerk?: boolean;
}): Promise<{ profile: Profile | null; errorReason?: string }> {
  await ensureSchemaColumns();

  const resolved = await resolveAuthenticatedUser();
  if (!resolved.userId) {
    return { profile: null, errorReason: resolved.reason || "Unauthorized" };
  }

  const userId = resolved.userId;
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
      return { profile: promoted || prof };
    }

    if (needsClerkRepair) {
      const clerkUser = await fetchClerkUserById(userId);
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
          if (synced) return { profile: synced };
        }
      } else if (resolved.jwtEmail && isSuperuserEmail(resolved.jwtEmail) && prof.role !== "superuser") {
        const [promoted] = await db
          .update(profiles)
          .set({
            email: resolved.jwtEmail,
            role: "superuser",
            levelLocked: true,
            updatedAt: new Date(),
          })
          .where(eq(profiles.clerkId, userId))
          .returning();
        if (promoted) return { profile: promoted };
      }
    }

    return { profile: prof };
  }

  const clerkUser = await fetchClerkUserById(userId);
  const extracted = clerkUser
    ? extractClerkEmails(clerkUser)
    : {
        primaryEmail: resolved.jwtEmail,
        allEmails: resolved.jwtEmail ? [resolved.jwtEmail.toLowerCase()] : [],
      };

  const email = extracted.primaryEmail || `${userId}@scholar.local`;
  const fullName = clerkUser
    ? [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
      clerkUser.username ||
      email.split("@")[0] ||
      "Scholar"
    : email.includes("@") && !email.endsWith("@scholar.local")
    ? email.split("@")[0]
    : "Scholar";
  const avatarUrl = clerkUser?.imageUrl || null;
  const role =
    extracted.allEmails.some(isSuperuserEmail) || isSuperuserEmail(email)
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
      levelLocked: role === "superuser",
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
    return { profile: created };
  }

  const [fallback] = await db
    .select()
    .from(profiles)
    .where(eq(profiles.clerkId, userId))
    .limit(1);

  return { profile: fallback || null, errorReason: fallback ? undefined : "Could not load scholar profile." };
}

export async function requireProfile(options?: {
  syncClerk?: boolean;
}): Promise<Profile | null> {
  const { profile } = await requireProfileWithDiagnostics(options);
  return profile;
}
