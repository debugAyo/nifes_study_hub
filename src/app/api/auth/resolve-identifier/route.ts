import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSchemaColumns } from "@/db/ensure-schema";
import { profiles } from "@/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";

const resolveSchema = z.object({
  identifier: z.string().trim().min(2).max(160),
});

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "anonymous";
  const rl = checkRateLimit(`resolve-id:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = resolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please enter your username or email address." },
      { status: 400 }
    );
  }

  const raw = parsed.data.identifier.trim();
  if (raw.includes("@")) {
    return NextResponse.json({ email: raw.toLowerCase() });
  }

  await ensureSchemaColumns();
  const db = getDb();
  const normalizedUsername = raw.toLowerCase();

  const found = await db
    .select({ email: profiles.email })
    .from(profiles)
    .where(sql`lower(${profiles.username}) = ${normalizedUsername}`)
    .limit(1);

  const email = found[0]?.email;
  if (!email || email.endsWith("@scholar.local")) {
    return NextResponse.json(
      {
        error:
          "We could not find an account with that username. Check your spelling or sign in with your email address.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json({ email });
}
