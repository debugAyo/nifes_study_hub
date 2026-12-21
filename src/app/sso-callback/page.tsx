import { AuthenticateWithRedirectCallback } from "@clerk/nextjs";

export default function SSOCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="surface-card p-6 text-center text-sm" style={{ color: "var(--ink-muted)" }}>
        Completing sign-in…
        <AuthenticateWithRedirectCallback
          signInFallbackRedirectUrl="/app"
          signUpFallbackRedirectUrl="/app"
        />
      </div>
    </div>
  );
}
