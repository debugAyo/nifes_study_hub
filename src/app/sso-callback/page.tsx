"use client";

import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";

export default function SSOCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="surface-card p-6 text-center text-sm space-y-3" style={{ color: "var(--ink-muted)" }}>
        <p>Completing Google sign-in…</p>
        <div id="clerk-captcha" />
        <AuthenticateWithRedirectCallback
          signInFallbackRedirectUrl="/app"
          signUpFallbackRedirectUrl="/app"
          signInForceRedirectUrl="/app"
          signUpForceRedirectUrl="/app"
        />
      </div>
    </div>
  );
}
