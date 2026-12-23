import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSchemaColumns } from "@/db/ensure-schema";
import { VALID_LEVELS, waitlistRegistrations } from "@/db/schema";
import { isAdminRole, requireProfile } from "@/lib/auth";
import {
  getWhatsAppGroupUrl,
  sendPrelaunchConfirmationEmail,
} from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(160),
  level: z.enum(VALID_LEVELS),
  department: z.string().trim().min(2, "Please enter your department.").max(120),
  whatsappPhone: z.string().trim().max(30).optional().default(""),
});

export async function GET() {
  await ensureSchemaColumns();
  const profile = await requireProfile({ syncClerk: true });
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = getDb();
  const rows = await db
    .select({
      id: waitlistRegistrations.id,
      fullName: waitlistRegistrations.fullName,
      email: waitlistRegistrations.email,
      level: waitlistRegistrations.level,
      department: waitlistRegistrations.department,
      whatsappPhone: waitlistRegistrations.whatsappPhone,
      emailVerified: waitlistRegistrations.emailVerified,
      welcomeEmailSent: waitlistRegistrations.welcomeEmailSent,
      launchEmailSent: waitlistRegistrations.launchEmailSent,
      launchEmailSentAt: waitlistRegistrations.launchEmailSentAt,
      verifiedAt: waitlistRegistrations.verifiedAt,
      createdAt: waitlistRegistrations.createdAt,
    })
    .from(waitlistRegistrations)
    .orderBy(desc(waitlistRegistrations.createdAt));

  return NextResponse.json({ data: rows });
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "anonymous";
  const rl = checkRateLimit(`waitlist:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Invalid registration details.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const { fullName, email, level, department, whatsappPhone } = parsed.data;
  await ensureSchemaColumns();
  const db = getDb();

  const existing = await db
    .select()
    .from(waitlistRegistrations)
    .where(eq(waitlistRegistrations.email, email))
    .limit(1);

  if (existing[0]?.emailVerified) {
    return NextResponse.json({
      ok: true,
      alreadyVerified: true,
      whatsappUrl: getWhatsAppGroupUrl(),
      registration: {
        id: existing[0].id,
        fullName: existing[0].fullName,
        email: existing[0].email,
        level: existing[0].level,
        department: existing[0].department,
      },
      message: "This email is already confirmed for the NIFES Study Hub launch!",
    });
  }

  const confirmToken = crypto.randomUUID();

  let saved = existing[0];
  if (saved) {
    const [updated] = await db
      .update(waitlistRegistrations)
      .set({
        fullName,
        level,
        department,
        whatsappPhone: whatsappPhone || "",
        confirmToken,
      })
      .where(eq(waitlistRegistrations.id, saved.id))
      .returning();
    saved = updated;
  } else {
    const [inserted] = await db
      .insert(waitlistRegistrations)
      .values({
        fullName,
        email,
        level,
        department,
        whatsappPhone: whatsappPhone || "",
        confirmToken,
      })
      .returning();
    saved = inserted;
  }

  const emailResult = await sendPrelaunchConfirmationEmail({
    to: email,
    fullName,
    level,
    department,
    confirmToken,
    origin: req.nextUrl.origin,
  });

  return NextResponse.json(
    {
      ok: true,
      alreadyVerified: false,
      emailSent: emailResult.sent,
      whatsappUrl: getWhatsAppGroupUrl(),
      registration: {
        id: saved.id,
        fullName: saved.fullName,
        email: saved.email,
        level: saved.level,
        department: saved.department,
      },
    },
    { status: existing[0] ? 200 : 201 }
  );
}
