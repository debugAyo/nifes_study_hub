import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { ensureSchemaColumns } from "@/db/ensure-schema";
import { waitlistRegistrations } from "@/db/schema";
import { getWhatsAppGroupUrl, sendWelcomeEmail } from "@/lib/email";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ error: "Missing confirmation token." }, { status: 400 });
  }

  await ensureSchemaColumns();
  const db = getDb();
  const rows = await db
    .select()
    .from(waitlistRegistrations)
    .where(eq(waitlistRegistrations.confirmToken, token))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return NextResponse.json(
      { error: "This confirmation link is invalid or has expired." },
      { status: 404 }
    );
  }

  let updated = row;
  if (!row.emailVerified) {
    const [verifiedRow] = await db
      .update(waitlistRegistrations)
      .set({
        emailVerified: true,
        verifiedAt: new Date(),
      })
      .where(eq(waitlistRegistrations.id, row.id))
      .returning();
    if (verifiedRow) updated = verifiedRow;
  }

  let welcomeSent = updated.welcomeEmailSent;
  if (!welcomeSent) {
    const res = await sendWelcomeEmail({
      to: updated.email,
      fullName: updated.fullName,
      level: updated.level,
    });
    if (res.sent) {
      await db
        .update(waitlistRegistrations)
        .set({ welcomeEmailSent: true })
        .where(eq(waitlistRegistrations.id, updated.id));
      welcomeSent = true;
    }
  }

  return NextResponse.json({
    ok: true,
    welcomeEmailSent: welcomeSent,
    whatsappUrl: getWhatsAppGroupUrl(),
    registration: {
      fullName: updated.fullName,
      email: updated.email,
      level: updated.level,
      department: updated.department,
      verifiedAt: updated.verifiedAt,
    },
  });
}
