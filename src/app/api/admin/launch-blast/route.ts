import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { waitlistRegistrations } from "@/db/schema";
import { isSuperuserRole, requireProfile } from "@/lib/auth";
import { sendLaunchAnnouncementBatch } from "@/lib/email";

const bodySchema = z
  .object({
    testOnly: z.boolean().optional().default(false),
  })
  .optional();

export async function POST(req: NextRequest) {
  const profile = await requireProfile({ syncClerk: true });
  if (!profile || !isSuperuserRole(profile.role)) {
    return NextResponse.json(
      { error: "Executive Superuser privileges required." },
      { status: 403 }
    );
  }

  const rawBody = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(rawBody);
  const testOnly = parsed.success ? Boolean(parsed.data?.testOnly) : false;

  if (testOnly) {
    if (!profile.email || !profile.email.includes("@") || profile.email.endsWith("@scholar.local")) {
      return NextResponse.json(
        { error: "Your superuser profile does not have a deliverable email address." },
        { status: 400 }
      );
    }

    const res = await sendLaunchAnnouncementBatch([
      {
        email: profile.email,
        fullName: profile.fullName || "Executive Scholar",
        level: profile.level || "100",
      },
    ]);

    if (!res.sent) {
      return NextResponse.json(
        { error: res.reason || "Failed to send test launch email." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      testOnly: true,
      sent: 1,
      remaining: 0,
      recipient: profile.email,
    });
  }

  const db = getDb();
  const eligible = await db
    .select()
    .from(waitlistRegistrations)
    .where(
      and(
        eq(waitlistRegistrations.emailVerified, true),
        eq(waitlistRegistrations.launchEmailSent, false)
      )
    )
    .orderBy(asc(waitlistRegistrations.id));

  if (eligible.length === 0) {
    return NextResponse.json({
      ok: true,
      testOnly: false,
      sent: 0,
      remaining: 0,
      message: "All verified pre-registrants have already received the launch announcement.",
    });
  }

  const batchRows = eligible.slice(0, 100);
  const remaining = Math.max(0, eligible.length - batchRows.length);

  const sendResult = await sendLaunchAnnouncementBatch(
    batchRows.map((r) => ({
      email: r.email,
      fullName: r.fullName,
      level: r.level,
    }))
  );

  if (!sendResult.sent) {
    return NextResponse.json(
      { error: sendResult.reason || "Failed to deliver launch emails via Resend." },
      { status: 502 }
    );
  }

  await db
    .update(waitlistRegistrations)
    .set({
      launchEmailSent: true,
      launchEmailSentAt: new Date(),
    })
    .where(
      inArray(
        waitlistRegistrations.id,
        batchRows.map((r) => r.id)
      )
    );

  return NextResponse.json({
    ok: true,
    testOnly: false,
    sent: sendResult.count,
    remaining,
  });
}
