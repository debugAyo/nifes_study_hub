const FRIENDLY_FALLBACK =
  "Something went wrong on our end — we are working on it. Please try again in a moment.";

const TECHNICAL_PATTERNS = [
  /bytestring/i,
  /unexpected token/i,
  /failed to fetch/i,
  /networkerror/i,
  /load failed/i,
  /econnrefused/i,
  /etimedout/i,
  /neon/i,
  /drizzle/i,
  /postgres/i,
  /cloudflare/i,
  /\br2\b/i,
  /r2_bucket/i,
  /r2_account/i,
  /clerk/i,
  /resend/i,
  /vercel/i,
  /supabase/i,
  /relation .* does not exist/i,
  /column .* does not exist/i,
  /syntax error at or near/i,
  /internal server error/i,
  /cannot read propert/i,
  /undefined is not/i,
  /http 5\d\d/i,
];

export function toFriendlyError(raw?: string | null, customFallback?: string): string {
  const fallback = customFallback || FRIENDLY_FALLBACK;
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  for (const pat of TECHNICAL_PATTERNS) {
    if (pat.test(trimmed)) {
      return fallback;
    }
  }

  const lower = trimmed.toLowerCase();
  if (lower.includes("password has been found in an online data breach") || lower.includes("pwned")) {
    return "Please choose a stronger, less common password — that password has appeared in a public data breach.";
  }
  if (lower.includes("form_password_incorrect") || lower.includes("password is incorrect")) {
    return "Incorrect password. Check your password and try again.";
  }
  if (lower.includes("couldn't find your account") || lower.includes("identifier_not_found")) {
    return "We could not find an account with that username or email address.";
  }

  return trimmed;
}
