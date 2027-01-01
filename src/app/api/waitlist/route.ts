import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { ensureSchemaColumns } from "@/db/ensure-schema";
import { VALID_LEVELS, profiles, waitlistRegistrations } from "@/db/schema";
import { isAdminRole, isSuperuserRole, requireProfile } from "@/lib/auth";
import {
  getWhatsAppGroupUrl,
  sendPrelaunchConfirmationEmail,
  sendWelcomeEmail,
} from "@/lib/email";
import { checkRateLimit } from "@/lib/rate-limit";

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(160),
  level: z.enum(VALID_LEVELS),
  department: z.string().trim().min(2, "Please enter your department.").max(120),
  whatsappPhone: z.string().trim().max(30).optional().default(""),
});

const patchWaitlistSchema = z.object({
  id: z.number().int().positive().optional(),
  action: z.enum(["resend_email", "resend_all_unverified"]),
});

export async function GET() {
  await ensureSchemaColumns();
  const profile = await requireProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const db = getDb();
  const [rows, profileRows] = await Promise.all([
    db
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
      .orderBy(desc(waitlistRegistrations.createdAt)),
    db
      .select({
        email: profiles.email,
        createdAt: profiles.createdAt,
      })
      .from(profiles),
  ]);

  const signedInMap = new Map<string, Date>();
  for (const p of profileRows) {
    if (p.email) signedInMap.set(p.email.trim().toLowerCase(), p.createdAt);
  }

  let convertedCount = 0;
  const enriched = rows.map((row) => {
    const signedAt = signedInMap.get(row.email.trim().toLowerCase()) || null;
    const hasSignedIn = Boolean(signedAt);
    if (hasSignedIn) convertedCount += 1;
    return {
      ...row,
      hasSignedIn,
      signedInAt: signedAt ? signedAt.toISOString() : null,
    };
  });

  const verifiedCount = enriched.filter((r) => r.emailVerified).length;
  const launchSentCount = enriched.filter((r) => r.launchEmailSent).length;

  return NextResponse.json({
    data: enriched,
    stats: {
      total: enriched.length,
      verified: verifiedCount,
      unverified: enriched.length - verifiedCount,
      launchSent: launchSentCount,
      convertedCount,
      totalProfiles: profileRows.length,
    },
  });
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

  const confirmToken = existing[0]?.confirmToken || crypto.randomUUID();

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

export async function PATCH(req: NextRequest) {
  await ensureSchemaColumns();
  const profile = await requireProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchWaitlistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid waitlist action" }, { status: 400 });
  }

  const db = getDb();

  if (parsed.data.action === "resend_all_unverified") {
    const unverified = await db
      .select()
      .from(waitlistRegistrations)
      .where(eq(waitlistRegistrations.emailVerified, false));

    if (unverified.length === 0) {
      return NextResponse.json({ ok: true, count: 0, message: "All pre-registered scholars are already verified." });
    }

    let sentCount = 0;
    let failedCount = 0;
    for (const row of unverified) {
      const res = await sendPrelaunchConfirmationEmail({
        to: row.email,
        fullName: row.fullName,
        level: row.level,
        department: row.department,
        confirmToken: row.confirmToken,
        origin: req.nextUrl.origin,
      });
      if (res.sent) sentCount += 1;
      else failedCount += 1;
    }

    return NextResponse.json({
      ok: true,
      kind: "bulk_confirmation",
      sentCount,
      failedCount,
      total: unverified.length,
    });
  }

  if (!parsed.data.id) {
    return NextResponse.json({ error: "Registration ID is required." }, { status: 400 });
  }

  const rows = await db
    .select()
    .from(waitlistRegistrations)
    .where(eq(waitlistRegistrations.id, parsed.data.id))
    .limit(1);

  const target = rows[0];
  if (!target) {
    return NextResponse.json({ error: "Registration entry not found" }, { status: 404 });
  }

  if (target.emailVerified) {
    const res = await sendWelcomeEmail({
      to: target.email,
      fullName: target.fullName,
      level: target.level,
    });
    if (!res.sent) {
      return NextResponse.json(
        { error: res.reason || "Failed to resend welcome email." },
        { status: 502 }
      );
    }
    if (!target.welcomeEmailSent) {
      await db
        .update(waitlistRegistrations)
        .set({ welcomeEmailSent: true })
        .where(eq(waitlistRegistrations.id, target.id));
    }
    return NextResponse.json({ ok: true, kind: "welcome", email: target.email });
  }

  const res = await sendPrelaunchConfirmationEmail({
    to: target.email,
    fullName: target.fullName,
    level: target.level,
    department: target.department,
    confirmToken: target.confirmToken,
    origin: req.nextUrl.origin,
  });

  if (!res.sent) {
    return NextResponse.json(
      { error: res.reason || "Failed to resend confirmation email." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, kind: "confirmation", email: target.email });
}

export async function DELETE(req: NextRequest) {
  await ensureSchemaColumns();
  const profile = await requireProfile();
  if (!profile || !isSuperuserRole(profile.role)) {
    return NextResponse.json(
      { error: "Executive Superuser privileges required to remove registrations." },
      { status: 403 }
    );
  }

  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Valid registration id required" }, { status: 400 });
  }

  const db = getDb();
  await db.delete(waitlistRegistrations).where(eq(waitlistRegistrations.id, id));
  return NextResponse.json({ ok: true });
}
