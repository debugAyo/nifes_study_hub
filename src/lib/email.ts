const DEFAULT_WHATSAPP_GROUP_URL =
  "https://chat.whatsapp.com/C0s5SDIl0se3k46gAuvT5k?s=cl&p=a&iam=2";

const DEFAULT_APP_URL = "https://studyhub.nifesfutminna.com.ng";

export function getWhatsAppGroupUrl(): string {
  const configured = process.env.NEXT_PUBLIC_WHATSAPP_GROUP_URL?.trim();
  return configured || DEFAULT_WHATSAPP_GROUP_URL;
}

export function getAppBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");
  return DEFAULT_APP_URL;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

interface SendEmailResult {
  sent: boolean;
  reason?: string;
}

async function sendViaResend(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.warn("[email] RESEND_API_KEY not configured; skipping send to", params.to);
    return { sent: false, reason: "RESEND_API_KEY not configured" };
  }

  const from =
    process.env.EMAIL_FROM?.trim() || "NIFES Study Hub <noreply@nifesfutminna.com.ng>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[email] Resend error:", res.status, body);
      return { sent: false, reason: `Resend HTTP ${res.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.error("[email] Resend request failed:", err);
    return { sent: false, reason: err instanceof Error ? err.message : "Network error" };
  }
}

export async function sendPrelaunchConfirmationEmail(params: {
  to: string;
  fullName: string;
  level: string;
  department: string;
  confirmToken: string;
  origin?: string;
}): Promise<SendEmailResult> {
  const baseUrl = (params.origin || getAppBaseUrl()).replace(/\/+$/, "");
  const confirmUrl = `${baseUrl}/register/confirm?token=${encodeURIComponent(params.confirmToken)}`;
  const firstName = escapeHtml(params.fullName.split(/\s+/)[0] || "Scholar");
  const safeLevel = escapeHtml(params.level);
  const safeDept = escapeHtml(params.department);

  const html = `
    <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; background: #faf7f0; color: #1f1a14; border: 1px solid #e4dccb; padding: 32px;">
      <p style="font-family: monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #6e6353; margin: 0 0 12px;">
        NIFES FUTMINNA · STUDY HUB
      </p>
      <h1 style="font-size: 24px; line-height: 1.25; margin: 0 0 16px;">
        Confirm your pre-launch registration, ${firstName}
      </h1>
      <p style="font-size: 15px; line-height: 1.6; color: #433a2e; margin: 0 0 16px;">
        Thank you for registering early for the <strong>NIFES FUTMinna Study Hub</strong> (${safeLevel} Level · ${safeDept}).
        Please verify your email address below so we can send you your welcome pack and our official WhatsApp community link.
      </p>
      <p style="margin: 24px 0;">
        <a href="${confirmUrl}" style="display: inline-block; background: #1f1a14; color: #faf7f0; text-decoration: none; padding: 12px 24px; font-family: sans-serif; font-size: 14px; font-weight: 600;">
          Confirm My Email Address
        </a>
      </p>
      <p style="font-size: 12px; color: #6e6353; line-height: 1.5; margin: 0;">
        Or copy this link into your browser:<br />
        <a href="${confirmUrl}" style="color: #8c5a2b;">${confirmUrl}</a>
      </p>
    </div>
  `;

  const text = [
    `Hello ${params.fullName.split(/\s+/)[0] || "Scholar"},`,
    "",
    `Thank you for pre-registering for NIFES FUTMinna Study Hub (${params.level} Level - ${params.department}).`,
    `Confirm your email address here to receive your welcome email and WhatsApp group link:`,
    confirmUrl,
  ].join("\n");

  return sendViaResend({
    to: params.to,
    subject: "Confirm your NIFES Study Hub pre-registration",
    html,
    text,
  });
}

export async function sendWelcomeEmail(params: {
  to: string;
  fullName: string;
  level?: string;
}): Promise<SendEmailResult> {
  const whatsappUrl = getWhatsAppGroupUrl();
  const appUrl = getAppBaseUrl();
  const firstName = escapeHtml(params.fullName.split(/\s+/)[0] || "Scholar");
  const levelLine = params.level ? ` for <strong>${escapeHtml(params.level)} Level</strong>` : "";

  const html = `
    <div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; background: #faf7f0; color: #1f1a14; border: 1px solid #e4dccb; padding: 32px;">
      <p style="font-family: monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #2d5a42; margin: 0 0 12px;">
        WELCOME TO THE FELLOWSHIP LIBRARY
      </p>
      <h1 style="font-size: 24px; line-height: 1.25; margin: 0 0 16px;">
        You're on the list, ${firstName}!
      </h1>
      <p style="font-size: 15px; line-height: 1.6; color: #433a2e; margin: 0 0 16px;">
        Your registration${levelLine} on the <strong>NIFES FUTMinna Study Hub</strong> is confirmed.
        We're organizing past questions, CBT mock sessions, and curated PDFs tailored to your level — and we'll notify you as soon as public access opens.
      </p>
      <div style="background: #f2ece0; border-left: 3px solid #2d5a42; padding: 16px; margin: 20px 0;">
        <p style="font-family: sans-serif; font-size: 13px; font-weight: 700; margin: 0 0 6px; color: #1f1a14;">
          Join the Study Hub WhatsApp Group for Launch Updates
        </p>
        <p style="font-family: sans-serif; font-size: 13px; color: #433a2e; margin: 0 0 14px;">
          Get notified immediately when materials go live, share course updates, and connect with fellow FUTMinna NIFES scholars.
        </p>
        <a href="${whatsappUrl}" style="display: inline-block; background: #2d5a42; color: #ffffff; text-decoration: none; padding: 10px 20px; font-family: sans-serif; font-size: 13px; font-weight: 600;">
          Join NIFES Study Hub WhatsApp Group
        </a>
      </div>
      <p style="font-size: 12px; color: #6e6353; line-height: 1.5; margin: 0;">
        Portal link: <a href="${appUrl}" style="color: #8c5a2b;">${appUrl}</a>
      </p>
    </div>
  `;

  const text = [
    `Welcome to NIFES FUTMinna Study Hub, ${params.fullName.split(/\s+/)[0] || "Scholar"}!`,
    "",
    `Your registration is confirmed. Join our Study Hub WhatsApp group for launch announcements and academic updates:`,
    whatsappUrl,
    "",
    `Portal: ${appUrl}`,
  ].join("\n");

  return sendViaResend({
    to: params.to,
    subject: "Welcome to NIFES FUTMinna Study Hub + WhatsApp Group",
    html,
    text,
  });
}
