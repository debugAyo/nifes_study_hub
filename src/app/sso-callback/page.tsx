"use client";

import { useEffect } from "react";
import { HandleSSOCallback, useAuth } from "@clerk/nextjs";

export default function SSOCallbackPage() {
  const { isLoaded, isSignedIn } = useAuth();

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      window.location.replace("/app");
    }
  }, [isLoaded, isSignedIn]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="surface-card p-6 text-center text-sm space-y-3" style={{ color: "var(--ink-muted)" }}>
        <p>Completing Google sign-in…</p>
        <div id="clerk-captcha" />
        <HandleSSOCallback
          navigateToApp={({ decorateUrl }) => {
            window.location.assign(decorateUrl("/app"));
          }}
          navigateToSignIn={() => {
            const originPath =
              typeof window !== "undefined"
                ? window.sessionStorage.getItem("nifes_auth_origin")
                : null;
            window.location.assign(originPath || "/sign-in");
          }}
          navigateToSignUp={() => {
            window.location.assign("/sign-up");
          }}
        />
      </div>
    </div>
  );
}
