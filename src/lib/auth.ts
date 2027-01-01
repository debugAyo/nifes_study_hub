import crypto from "node:crypto";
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
  if (raw.startsWith("#")) {
    raw = raw.replace(/^#+\s*/, "");
  }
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
    return "Vercel CLERK_SECRET_KEY is empty. Add your full sk_live_ secret key in Vercel -> Environment Variables and Redeploy.";
  }
  if (
    sk.includes("ADD_A_NEW_SECRET_KEY") ||
    sk.includes("YOUR_SECRET_KEY") ||
    sk.includes("...") ||
    sk.length < 35
  ) {
    return "Vercel CLERK_SECRET_KEY is still a placeholder or masked value (e.g. sk_live_ADD_A_NEW_SECRET_KEY_HERE or contains '...'). In Clerk Dashboard (Production) -> Configure -> API Keys -> Secret keys, reveal and copy your real sk_live_ key into Vercel and Redeploy.";
  }
  if (pk.startsWith("pk_live_") && sk.startsWith("sk_test_")) {
    return "Vercel key mismatch: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is Production (pk_live_), while CLERK_SECRET_KEY is Test (sk_test_). Replace CLERK_SECRET_KEY in Vercel with your sk_live_ key and Redeploy.";
  }
  if (pk.startsWith("pk_test_") && sk.startsWith("sk_live_")) {
    return "Vercel key mismatch: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is Test (pk_test_), while CLERK_SECRET_KEY is Production (sk_live_). Make both keys match and Redeploy.";
  }
  return null;
}

function getClerkFrontendHost(): string | null {
  const pk = (process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || "")
    .trim()
    .replace(/^["']+|["']+$/g, "");
  const match = pk.match(/^pk_(?:live|test)_(.+)$/);
  if (!match) return null;
  try {
    const decoded = Buffer.from(match[1], "base64").toString("utf8").replace(/\$$/, "").trim();
    if (decoded && decoded.includes(".") && !decoded.includes("/")) {
      return decoded;
    }
  } catch {
    // ignore invalid base64
  }
  return null;
}

interface JwksCacheState {
  host: string;
  fetchedAt: number;
  pemsByKid: Record<string, string>;
  firstPem: string | null;
}

let _jwksCache: JwksCacheState | null = null;
const JWKS_TTL_MS = 60 * 60 * 1000;

async function resolveClerkPublicPem(kid?: string): Promise<string | null> {
  const host = getClerkFrontendHost();
  if (!host) return null;

  const now = Date.now();
  const needsRefresh =
    !_jwksCache ||
    _jwksCache.host !== host ||
    now - _jwksCache.fetchedAt > JWKS_TTL_MS ||
    (kid ? !_jwksCache.pemsByKid[kid] : !_jwksCache.firstPem);

  if (needsRefresh) {
    try {
      const res = await fetch(`https://${host}/.well-known/jwks.json`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as {
          keys?: Array<crypto.JsonWebKey & { kid?: string }>;
        };
        const pemsByKid: Record<string, string> = {};
        let firstPem: string | null = null;

        for (const jwk of json.keys || []) {
          try {
            const pubKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
            const pem = pubKey.export({ type: "spki", format: "pem" }).toString();
            if (!firstPem) firstPem = pem;
            if (jwk.kid) pemsByKid[jwk.kid] = pem;
          } catch (e) {
            console.warn("[auth] Failed to convert JWK to PEM:", e);
          }
        }

        _jwksCache = { host, fetchedAt: now, pemsByKid, firstPem };
      }
    } catch (err) {
      console.warn("[auth] Public JWKS fetch failed:", err);
    }
  }

  if (!_jwksCache) return null;
  if (kid && _jwksCache.pemsByKid[kid]) return _jwksCache.pemsByKid[kid];
  return _jwksCache.firstPem;
}

function readJwtKid(token: string): string | undefined {
  try {
    const headerB64 = token.split(".")[0];
    if (!headerB64) return undefined;
    const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as {
      kid?: string;
    };
    return header.kid;
  } catch {
    return undefined;
  }
}

function extractCandidateTokens(authHeader: string, cookieHeader: string): string[] {
  const list: string[] = [];
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) list.push(bearer);
  }
  if (cookieHeader) {
    const parts = cookieHeader.split(";");
    for (const part of parts) {
      const idx = part.indexOf("=");
      if (idx === -1) continue;
      const name = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if ((name === "__session" || name.startsWith("__session_")) && val) {
        try {
          const decoded = decodeURIComponent(val);
          if (!list.includes(decoded)) list.push(decoded);
        } catch {
          if (!list.includes(val)) list.push(val);
        }
      }
    }
  }
  return list;
}

interface VerifyTokenOutcome {
  data?: {
    sub?: string;
    email?: string;
    primary_email?: string;
  };
  sub?: string;
  email?: string;
  primary_email?: string;
  errors?: Array<{ message?: string; longMessage?: string; reason?: string }>;
}

async function verifyClerkJwtCandidate(token: string): Promise<{
  userId: string | null;
  jwtEmail: string | null;
  verifyError?: string;
}> {
  const kid = readJwtKid(token);
  const pem = await resolveClerkPublicPem(kid);

  if (pem) {
    try {
      const res = (await verifyToken(token, {
        jwtKey: pem,
        clockSkewInMs: 60_000,
      })) as unknown as VerifyTokenOutcome;

      const payload = res?.data || (res?.sub ? res : undefined);
      if (payload?.sub) {
        const emailClaim =
          typeof payload.email === "string"
            ? payload.email
            : typeof payload.primary_email === "string"
            ? payload.primary_email
            : null;
        return { userId: payload.sub, jwtEmail: emailClaim };
      }
      if (res?.errors?.[0]) {
        const e = res.errors[0];
        return {
          userId: null,
          jwtEmail: null,
          verifyError: e.longMessage || e.message || e.reason || "Invalid session JWT",
        };
      }
    } catch (err) {
      return {
        userId: null,
        jwtEmail: null,
        verifyError: err instanceof Error ? err.message : "JWT verification error",
      };
    }
  }

  const secretKey = getCleanClerkSecretKey();
  if (secretKey && !diagnoseClerkKeyConfig()) {
    try {
      const res = (await verifyToken(token, {
        secretKey,
        clockSkewInMs: 60_000,
      })) as unknown as VerifyTokenOutcome;

      const payload = res?.data || (res?.sub ? res : undefined);
      if (payload?.sub) {
        const emailClaim =
          typeof payload.email === "string"
            ? payload.email
            : typeof payload.primary_email === "string"
            ? payload.primary_email
            : null;
        return { userId: payload.sub, jwtEmail: emailClaim };
      }
      if (res?.errors?.[0]) {
        const e = res.errors[0];
        return {
          userId: null,
          jwtEmail: null,
          verifyError: e.longMessage || e.message || e.reason || "Secret key verification failed",
        };
      }
    } catch (err) {
      return {
        userId: null,
        jwtEmail: null,
        verifyError: err instanceof Error ? err.message : "Secret key verification error",
      };
    }
  }

  return {
    userId: null,
    jwtEmail: null,
    verifyError: diagnoseClerkKeyConfig() || "Unable to resolve Clerk verification key.",
  };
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

  try {
    const reqHeaders = await headers();
    const authHeader = reqHeaders.get("authorization") || reqHeaders.get("Authorization") || "";
    const cookieHeader = reqHeaders.get("cookie") || "";
    const candidates = extractCandidateTokens(authHeader, cookieHeader);

    let lastVerifyError: string | undefined;
    for (const token of candidates) {
      const verified = await verifyClerkJwtCandidate(token);
      if (verified.userId) {
        return { userId: verified.userId, jwtEmail: verified.jwtEmail };
      }
      if (verified.verifyError) {
        lastVerifyError = verified.verifyError;
      }
    }

    if (lastVerifyError) {
      return {
        userId: null,
        jwtEmail: null,
        reason: keyDiag ? `${keyDiag} (${lastVerifyError})` : `Session verification failed: ${lastVerifyError}`,
      };
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Header inspection failed";
    return { userId: null, jwtEmail: null, reason: keyDiag || errMsg };
  }

  return {
    userId: null,
    jwtEmail: null,
    reason: keyDiag || "Unauthorized — no active verified Clerk session token reached the server.",
  };
}

async function fetchClerkUserById(userId: string): Promise<{
  user: ClerkUserLike | null;
  apiError?: string;
}> {
  const keyDiag = diagnoseClerkKeyConfig();
  if (keyDiag) {
    return { user: null, apiError: keyDiag };
  }

  const secretKey = getCleanClerkSecretKey();
  try {
    const client = createClerkClient({ secretKey });
    const user = await client.users.getUser(userId);
    if (user) return { user: user as unknown as ClerkUserLike };
  } catch (err) {
    const status =
      err && typeof err === "object" && "status" in err
        ? Number((err as { status?: unknown }).status)
        : undefined;
    const msg = err instanceof Error ? err.message : "Clerk Backend API error";
    console.error("[auth] createClerkClient.users.getUser failed:", status, msg);

    if (status === 401 || status === 403 || msg.toLowerCase().includes("authentication invalid")) {
      return {
        user: null,
        apiError:
          "Vercel CLERK_SECRET_KEY was rejected by Clerk (HTTP 401 Invalid Secret Key). Copy your real unmasked sk_live_ secret key from Clerk Dashboard (Production) -> Configure -> API Keys -> Secret keys into Vercel -> Environment Variables -> CLERK_SECRET_KEY, then Redeploy Vercel.",
      };
    }
    if (status === 404) {
      return {
        user: null,
        apiError:
          "Vercel CLERK_SECRET_KEY belongs to a different Clerk app than NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY (user not found in that secret key's instance). Copy the sk_live_ secret key from your Production Nifes Study Hub Clerk app into Vercel and Redeploy.",
      };
    }
    return { user: null, apiError: `Clerk user lookup failed: ${msg}` };
  }

  const fallbackUser = await currentUser().catch(() => null);
  return { user: fallbackUser };
}

async function generateUniqueUsername(
  db: ReturnType<typeof getDb>,
  email: string
): Promise<string | null> {
  if (!email || !email.includes("@") || email.endsWith("@scholar.local")) {
    return null;
  }
  const rawBase = email
    .split("@")[0]
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 18);
  const base = rawBase.length >= 3 ? rawBase : `scholar_${rawBase || "user"}`.slice(0, 18);

  for (let i = 0; i < 8; i++) {
    const candidate = i === 0 ? base : `${base}${i === 1 ? "" : ""}${i + Math.floor(Math.random() * 9)}`;
    const normalized = i === 0 ? base : `${base}${i === 1 ? Math.floor(10 + Math.random() * 89) : Math.floor(100 + Math.random() * 899)}`;
    const finalName = (i === 0 ? candidate : normalized).slice(0, 24);
    try {
      const taken = await db
        .select({ clerkId: profiles.clerkId })
        .from(profiles)
        .where(eq(profiles.username, finalName))
        .limit(1);
      if (!taken[0]) return finalName;
    } catch {
      return null;
    }
  }
  return null;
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
    const hasBrokenEmail =
      !prof.email || prof.email.endsWith("@scholar.local") || !prof.email.includes("@");
    const hasMissingName = !prof.fullName || prof.fullName === "Scholar";
    const needsClerkRepair =
      Boolean(options?.syncClerk) || hasBrokenEmail || hasMissingName;

    if (prof.role !== "superuser" && isSuperuserEmail(prof.email)) {
      const [promoted] = await db
        .update(profiles)
        .set({ role: "superuser", levelLocked: true, updatedAt: new Date() })
        .where(eq(profiles.clerkId, userId))
        .returning();
      return { profile: promoted || prof };
    }

    if (needsClerkRepair) {
      const { user: clerkUser, apiError } = await fetchClerkUserById(userId);
      if (clerkUser) {
        const { primaryEmail, allEmails } = extractClerkEmails(clerkUser);
        const shouldPromote =
          prof.role !== "superuser" &&
          (isSuperuserEmail(prof.email) || allEmails.some(isSuperuserEmail));

        const repairedEmail =
          primaryEmail && (hasBrokenEmail || shouldPromote) ? primaryEmail : prof.email;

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
      } else if (hasBrokenEmail && apiError) {
        return { profile: null, errorReason: apiError };
      }
    }

    // Safely auto-assign a clean username for existing Google/email accounts missing one
    if (!prof.username && prof.email && prof.email.includes("@") && !prof.email.endsWith("@scholar.local")) {
      try {
        const autoUsername = await generateUniqueUsername(db, prof.email);
        if (autoUsername) {
          const [withUsername] = await db
            .update(profiles)
            .set({ username: autoUsername, updatedAt: new Date() })
            .where(eq(profiles.clerkId, userId))
            .returning();
          if (withUsername) return { profile: withUsername };
        }
      } catch {
        // Non-blocking: never prevent login on username auto-sync race
      }
    }

    return { profile: prof };
  }

  const { user: clerkUser, apiError } = await fetchClerkUserById(userId);
  if (!clerkUser && !resolved.jwtEmail && apiError) {
    // Do not insert a broken @scholar.local Student Scholar row when CLERK_SECRET_KEY is invalid
    return { profile: null, errorReason: apiError };
  }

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
  const initialUsername = clerkUser?.username
    ? clerkUser.username.trim().toLowerCase()
    : await generateUniqueUsername(db, email);
  const hasPassword = Boolean(
    (clerkUser as unknown as { passwordEnabled?: boolean } | null)?.passwordEnabled
  );
  const role =
    extracted.allEmails.some(isSuperuserEmail) || isSuperuserEmail(email)
      ? "superuser"
      : "user";

  const [created] = await db
    .insert(profiles)
    .values({
      clerkId: userId,
      email,
      username: initialUsername,
      fullName,
      avatarUrl,
      level: "100",
      levelLocked: role === "superuser",
      role,
      hasPassword,
      onboarded: false,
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

  return {
    profile: fallback || null,
    errorReason: fallback ? undefined : "Could not load scholar profile.",
  };
}

export async function requireProfile(options?: {
  syncClerk?: boolean;
}): Promise<Profile | null> {
  const { profile } = await requireProfileWithDiagnostics(options);
  return profile;
}
