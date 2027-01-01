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

function firstNameOf(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || "Scholar";
}

function renderEmailShell(params: {
  previewText: string;
  eyebrow: string;
  eyebrowColor?: string;
  headline: string;
  bodyHtml: string;
}): string {
  const appUrl = getAppBaseUrl();
  const logoUrl = `${appUrl}/logo.png`;
  const eyebrowColor = params.eyebrowColor || "#31593c";

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(params.headline)}</title>
  </head>
  <body style="margin: 0; padding: 0; background-color: #f6f4ee; color: #161816; -webkit-font-smoothing: antialiased;">
    <div style="display: none; max-height: 0; overflow: hidden; opacity: 0; mso-hide: all;">
      ${escapeHtml(params.previewText)}
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f6f4ee; padding: 32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="max-width: 560px; width: 100%; background-color: #fbfaf6; border: 1px solid #e5e1d5;">
            <tr>
              <td style="padding: 20px 32px; border-bottom: 1px solid #e5e1d5;">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td style="vertical-align: middle; padding-right: 10px;">
                      <img src="${logoUrl}" alt="NIFES Study Hub" width="28" height="28" style="display: block; border: 1px solid #e5e1d5;" />
                    </td>
                    <td style="vertical-align: middle; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 16px; font-weight: 700; color: #161816; letter-spacing: -0.01em;">
                      NIFES <span style="font-family: Georgia, 'Times New Roman', serif; font-style: italic; font-weight: 400; color: #31593c;">Study Hub</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding: 32px;">
                <p style="font-family: 'Courier New', Courier, monospace; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: ${eyebrowColor}; margin: 0 0 10px; font-weight: 600;">
                  ${escapeHtml(params.eyebrow)}
                </p>
                <h1 style="font-family: Georgia, 'Times New Roman', serif; font-size: 26px; line-height: 1.25; font-weight: 600; color: #161816; margin: 0 0 18px;">
                  ${params.headline}
                </h1>
                ${params.bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding: 18px 32px; border-top: 1px solid #e5e1d5; background-color: #f6f4ee;">
                <p style="font-family: 'Courier New', Courier, monospace; font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: #6e7771; margin: 0 0 4px;">
                  NIFES FUTMinna · Study Hub
                </p>
                <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; color: #6e7771; margin: 0;">
                  <a href="${appUrl}" style="color: #31593c; text-decoration: underline;">${appUrl}</a>
                  &nbsp;·&nbsp; Developed by <a href="https://github.com/debugAyo" style="color: #353b37; text-decoration: underline;">debugAyo</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export interface SendEmailResult {
  sent: boolean;
  reason?: string;
}

function getEmailFrom(): string {
  return (
    process.env.EMAIL_FROM?.trim() ||
    "NIFES Study Hub <noreply@mail.nifesfutminna.com.ng>"
  );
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
    return { sent: false, reason: "Email delivery service is not configured." };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: getEmailFrom(),
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[email] Resend error:", res.status, body);
      return { sent: false, reason: `Email delivery error (HTTP ${res.status})` };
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
  const rawFirst = firstNameOf(params.fullName);
  const firstName = escapeHtml(rawFirst);
  const safeLevel = escapeHtml(params.level);
  const safeDept = escapeHtml(params.department);

  const bodyHtml = `
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 15px; line-height: 1.65; color: #353b37; margin: 0 0 18px;">
      Thank you for reserving your place on <strong>NIFES Study Hub</strong>. Confirm your email address below so we can send your welcome note and the link to our official WhatsApp study group.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ece8dc; border: 1px solid #e5e1d5; margin: 0 0 22px;">
      <tr>
        <td style="padding: 14px 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; color: #353b37; line-height: 1.6;">
          <div><span style="font-family: 'Courier New', Courier, monospace; font-size: 11px; text-transform: uppercase; color: #6e7771;">LEVEL:</span>&nbsp; <strong>${safeLevel} Level</strong></div>
          <div><span style="font-family: 'Courier New', Courier, monospace; font-size: 11px; text-transform: uppercase; color: #6e7771;">DEPARTMENT:</span>&nbsp; <strong>${safeDept}</strong></div>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 24px;">
      <a href="${confirmUrl}" style="display: inline-block; background-color: #161816; color: #fbfaf6; text-decoration: none; padding: 12px 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 14px; font-weight: 600;">
        Confirm My Email
      </a>
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top: 1px solid #e5e1d5; border-bottom: 1px solid #e5e1d5; margin: 0 0 18px;">
      <tr>
        <td style="padding: 12px 0; font-family: 'Courier New', Courier, monospace; font-size: 11px; color: #353b37; line-height: 1.8;">
          <div><strong style="color: #31593c;">01</strong>&nbsp; Confirm email address</div>
          <div><strong style="color: #31593c;">02</strong>&nbsp; Join the WhatsApp study group</div>
          <div><strong style="color: #31593c;">03</strong>&nbsp; Get notified at launch</div>
        </td>
      </tr>
    </table>
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; color: #6e7771; line-height: 1.55; margin: 0 0 8px;">
      Or copy this link into your browser:<br />
      <a href="${confirmUrl}" style="color: #31593c; word-break: break-all;">${confirmUrl}</a>
    </p>
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; color: #6e7771; margin: 0;">
      If you did not register, you can safely ignore this email.
    </p>
  `;

  const html = renderEmailShell({
    previewText: "One step left: confirm your email to secure early access.",
    eyebrow: "PRE-LAUNCH REGISTRATION",
    headline: `One step left, ${firstName}.`,
    bodyHtml,
  });

  const text = [
    `One step left, ${rawFirst}.`,
    "",
    `Thank you for reserving your place on NIFES Study Hub (${params.level} Level · ${params.department}).`,
    "Confirm your email address below so we can send your welcome note and the link to our official WhatsApp study group:",
    confirmUrl,
    "",
    "01 - Confirm email address",
    "02 - Join the WhatsApp study group",
    "03 - Get notified at launch",
    "",
    "If you did not register, you can safely ignore this email.",
  ].join("\n");

  return sendViaResend({
    to: params.to,
    subject: `Confirm your NIFES Study Hub registration, ${rawFirst}`,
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
  const rawFirst = firstNameOf(params.fullName);
  const firstName = escapeHtml(rawFirst);
  const levelClause = params.level ? ` for <strong>${escapeHtml(params.level)} Level</strong>` : "";

  const bodyHtml = `
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 15px; line-height: 1.65; color: #353b37; margin: 0 0 18px;">
      Hello ${firstName}, your place${levelClause} on <strong>NIFES Study Hub</strong> is confirmed. While we prepare past questions, CBT practice and course notes for your level, join other FUTMinna students in our WhatsApp study group for updates.
    </p>
    <p style="margin: 0 0 24px;">
      <a href="${whatsappUrl}" style="display: inline-block; background-color: #31593c; color: #fbfaf6; text-decoration: none; padding: 12px 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 14px; font-weight: 600;">
        Join the WhatsApp Study Group
      </a>
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ece8dc; border: 1px solid #e5e1d5; margin: 0 0 16px;">
      <tr>
        <td style="padding: 16px;">
          <p style="font-family: 'Courier New', Courier, monospace; font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #6e7771; margin: 0 0 10px; font-weight: 600;">
            WHAT IS COMING
          </p>
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; color: #353b37; line-height: 1.85;">
            <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">01</span>&nbsp; Past questions for your department</div>
            <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">02</span>&nbsp; Timed CBT practice</div>
            <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">03</span>&nbsp; Course notes and materials</div>
            <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">04</span>&nbsp; CGPA tracker and study tools</div>
          </div>
        </td>
      </tr>
    </table>
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 12px; color: #6e7771; margin: 0;">
      Portal address: <a href="${appUrl}" style="color: #31593c;">${appUrl}</a>
    </p>
  `;

  const html = renderEmailShell({
    previewText: "Your place is confirmed. Join the NIFES Study Hub WhatsApp study group.",
    eyebrow: "REGISTRATION CONFIRMED",
    headline: "You're on the list.",
    bodyHtml,
  });

  const text = [
    `Welcome to NIFES Study Hub, ${rawFirst}.`,
    "",
    "Your place is confirmed. Join other FUTMinna students in our WhatsApp study group for launch updates:",
    whatsappUrl,
    "",
    "01 - Past questions for your department",
    "02 - Timed CBT practice",
    "03 - Course notes and materials",
    "04 - CGPA tracker and study tools",
    "",
    `Portal: ${appUrl}`,
  ].join("\n");

  return sendViaResend({
    to: params.to,
    subject: `Welcome to NIFES Study Hub, ${rawFirst}`,
    html,
    text,
  });
}

export interface LaunchRecipient {
  email: string;
  fullName: string;
  level: string;
}

export function buildLaunchEmailPayload(recipient: LaunchRecipient) {
  const appUrl = getAppBaseUrl();
  const params = new URLSearchParams({
    email: recipient.email,
    name: recipient.fullName,
    from: "launch",
  });
  const signUpUrl = `${appUrl}/sign-up?${params.toString()}`;
  const rawFirst = firstNameOf(recipient.fullName);
  const firstName = escapeHtml(rawFirst);
  const safeLevel = escapeHtml(recipient.level || "100");
  const safeEmail = escapeHtml(recipient.email);

  const bodyHtml = `
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 15px; line-height: 1.65; color: #353b37; margin: 0 0 14px;">
      Happy New Year 2027, ${firstName}. <strong>NIFES Study Hub</strong> is now officially open.
    </p>
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 14px; line-height: 1.65; color: #353b37; margin: 0 0 18px;">
      We are launching first with the complete <strong>100 Level First Semester</strong> study archive — with course libraries and past questions for <strong>200L–500L</strong> rolling out next. Your workspace is registered for <strong>${safeLevel} Level</strong>.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ece8dc; border: 1px solid #e5e1d5; margin: 0 0 22px;">
      <tr>
        <td style="padding: 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 13px; color: #353b37; line-height: 1.85;">
          <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">01</span>&nbsp; Course libraries with inline PDF reading &amp; downloads</div>
          <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">02</span>&nbsp; Timed CBT practice with instant grades &amp; explanations</div>
          <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">03</span>&nbsp; Personal study streak, activity chart &amp; recent history</div>
          <div><span style="font-family: 'Courier New', Courier, monospace; font-weight: 700; color: #31593c;">04</span>&nbsp; CGPA calculator, scientific calculator &amp; Pomodoro timer</div>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 22px;">
      <a href="${signUpUrl}" style="display: inline-block; background-color: #161816; color: #fbfaf6; text-decoration: none; padding: 12px 26px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 14px; font-weight: 600;">
        Open Study Hub
      </a>
    </p>
    <p style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 14px; line-height: 1.65; color: #353b37; margin: 0 0 18px;">
      Please sign up with the same email you registered with (<strong>${safeEmail}</strong>) so your level is set up cleanly. The Study Hub is free for every FUTMinna student — feel free to share it with your coursemates, and upload any clean past-question PDFs to help build your department&apos;s archive.
    </p>
    <p style="font-family: Georgia, 'Times New Roman', serif; font-size: 14px; line-height: 1.6; color: #161816; margin: 0;">
      Wishing you a fruitful 2027. Study diligently, and stay prayerful.<br />
      <span style="color: #6e7771;">NIFES FUTMinna Academic Team</span>
    </p>
  `;

  const html = renderEmailShell({
    previewText: "Happy New Year 2027 — NIFES Study Hub is officially open.",
    eyebrow: "HAPPY NEW YEAR 2027 · NOW OPEN",
    headline: "The Study Hub is live.",
    bodyHtml,
  });

  const text = [
    `Happy New Year 2027, ${rawFirst}.`,
    "",
    "NIFES Study Hub is now officially open.",
    `We are launching first with the complete 100 Level First Semester study archive — with course libraries and past questions for 200L–500L rolling out next. Your workspace is registered for ${recipient.level || "100"} Level.`,
    "",
    "01 - Course libraries with inline PDF reading & downloads",
    "02 - Timed CBT practice with instant grades & explanations",
    "03 - Personal study streak, activity chart & recent history",
    "04 - CGPA calculator, scientific calculator & Pomodoro timer",
    "",
    `Open Study Hub: ${signUpUrl}`,
    "",
    `Please sign up with the same email you registered with (${recipient.email}). The Study Hub is free for every FUTMinna student — feel free to share it with your coursemates, and upload any clean past-question PDFs to help build your department's archive.`,
    "",
    "Wishing you a fruitful 2027. Study diligently, and stay prayerful.",
    "NIFES FUTMinna Academic Team",
  ].join("\n");

  return {
    from: getEmailFrom(),
    to: [recipient.email],
    subject: `Happy New Year — NIFES Study Hub is now open, ${rawFirst}`,
    html,
    text,
  };
}

export async function sendLaunchAnnouncementBatch(
  recipients: LaunchRecipient[]
): Promise<{ sent: boolean; count: number; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, count: 0, reason: "Email delivery service is not configured." };
  }
  if (recipients.length === 0) {
    return { sent: true, count: 0 };
  }

  const batchPayload = recipients.slice(0, 100).map(buildLaunchEmailPayload);

  try {
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(batchPayload),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error("[email] Resend batch error:", res.status, body);
      return { sent: false, count: 0, reason: `Email batch delivery error (HTTP ${res.status})` };
    }

    return { sent: true, count: batchPayload.length };
  } catch (err) {
    console.error("[email] Resend batch request failed:", err);
    return {
      sent: false,
      count: 0,
      reason: err instanceof Error ? err.message : "Network error sending batch",
    };
  }
}
