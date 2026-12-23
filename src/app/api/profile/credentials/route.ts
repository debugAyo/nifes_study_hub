import { NextRequest, NextResponse } from "next/server";
import { createClerkClient } from "@clerk/nextjs/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSchemaColumns } from "@/db/ensure-schema";
import { profiles } from "@/db/schema";
import { getCleanClerkSecretKey, requireProfile } from "@/lib/auth";
import { toFriendlyError } from "@/lib/friendly-error";
import { checkRateLimit } from "@/lib/rate-limit";

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,24}$/;

const credentialsSchema = z
  .object({
    username: z
      .string()
      .trim()
      .refine((v) => v === "" || USERNAME_REGEX.test(v), {
        message: "Username must be 3–24 characters using letters, numbers, _, ., or -.",
      })
      .optional(),
    newPassword: z
      .string()
      .refine((v) => v === "" || (v.length >= 8 && v.length <= 128), {
        message: "Password must be at least 8 characters long.",
      })
      .optional(),
  })
  .refine((d) => Boolean(d.username?.trim() || d.newPassword?.trim()), {
    message: "Enter a username or a new password to save.",
  });

export async function POST(req: NextRequest) {
  await ensureSchemaColumns();
  const profile = await requireProfile();
  if (!profile) {
    return NextResponse.json({ error: "Please sign in to update credentials." }, { status: 401 });
  }

  const rl = checkRateLimit(`creds:${profile.clerkId}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many credential updates. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || "Invalid username or password.";
    return NextResponse.json({ error: firstMsg }, { status: 400 });
  }

  const cleanUsername = parsed.data.username?.trim().toLowerCase() || "";
  const cleanPassword = parsed.data.newPassword || "";

  const db = getDb();

  if (cleanUsername) {
    const conflict = await db
      .select({ clerkId: profiles.clerkId })
      .from(profiles)
      .where(
        and(
          sql`lower(${profiles.username}) = ${cleanUsername}`,
          ne(profiles.clerkId, profile.clerkId)
        )
      )
      .limit(1);

    if (conflict[0]) {
      return NextResponse.json(
        { error: `The username "${cleanUsername}" is already in use. Choose another one.` },
        { status: 409 }
      );
    }
  }

  const secretKey = getCleanClerkSecretKey();
  if (!secretKey) {
    return NextResponse.json(
      {
        error:
          "Something went wrong on our end — we are working on it. Please try again shortly.",
      },
      { status: 500 }
    );
  }

  const client = createClerkClient({ secretKey });

  // Sync password and metadata directly to Clerk
  if (cleanPassword) {
    try {
      await client.users.updateUser(profile.clerkId, {
        password: cleanPassword,
      });
    } catch (err: unknown) {
      const clerkErr = err as {
        errors?: Array<{ longMessage?: string; message?: string }>;
        message?: string;
      };
      const rawMsg =
        clerkErr?.errors?.[0]?.longMessage ||
        clerkErr?.errors?.[0]?.message ||
        clerkErr?.message ||
        "Could not update password.";
      return NextResponse.json(
        { error: toFriendlyError(rawMsg, "Could not update password right now — we are working on it.") },
        { status: 400 }
      );
    }
  }

  if (cleanUsername) {
    // Sync username to Clerk publicMetadata (and Clerk username field if enabled in Clerk Dashboard)
    try {
      await client.users.updateUserMetadata(profile.clerkId, {
        publicMetadata: { username: cleanUsername },
      });
      await client.users
        .updateUser(profile.clerkId, { username: cleanUsername })
        .catch(() => null);
    } catch {
      // Non-fatal metadata sync
    }
  }

  const dbUpdates: Partial<typeof profiles.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (cleanUsername) dbUpdates.username = cleanUsername;
  if (cleanPassword) dbUpdates.hasPassword = true;

  const [updated] = await db
    .update(profiles)
    .set(dbUpdates)
    .where(eq(profiles.clerkId, profile.clerkId))
    .returning();

  return NextResponse.json({
    ok: true,
    profile: updated,
    passwordUpdated: Boolean(cleanPassword),
    usernameUpdated: Boolean(cleanUsername),
  });
}
