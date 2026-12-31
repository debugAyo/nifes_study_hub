"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import * as ClerkNext from "@clerk/nextjs";
import { useAuth } from "@clerk/nextjs";

interface HandleSSOCallbackProps {
  navigateToApp?: (opts: { decorateUrl: (url: string) => string }) => void;
  navigateToSignIn?: () => void;
  navigateToSignUp?: () => void;
}

interface LegacyRedirectCallbackProps {
  signInFallbackRedirectUrl?: string;
  signUpFallbackRedirectUrl?: string;
  signInForceRedirectUrl?: string;
  signUpForceRedirectUrl?: string;
}

const ClerkComponents = ClerkNext as unknown as {
  HandleSSOCallback?: React.ComponentType<HandleSSOCallbackProps>;
  AuthenticateWithRedirectCallback: React.ComponentType<LegacyRedirectCallbackProps>;
  useSignUp: () => {
    signUp?: {
      status?: string | null;
      firstName?: string | null;
      lastName?: string | null;
      missingFields?: string[];
      create?: (params: Record<string, unknown>) => Promise<{ error?: unknown }>;
      update?: (params: Record<string, unknown>) => Promise<{ error?: unknown }>;
      finalize?: (params?: {
        navigate?: (opts: { decorateUrl: (url: string) => string }) => void | Promise<void>;
      }) => Promise<{ error?: unknown }>;
    };
  };
};

function generateInitialOAuthSecret(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  const bytes = new Uint8Array(24);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = "Nf!9";
  for (let i = 0; i < bytes.length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export default function SSOCallbackPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signUp } = ClerkComponents.useSignUp();
  const [statusText, setStatusText] = useState("Completing Google sign-in…");
  const [showManualFallback, setShowManualFallback] = useState(false);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      window.location.replace("/app");
    }
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setShowManualFallback(true);
    }, 9000);
    return () => window.clearTimeout(t);
  }, []);

  const handleNavigateToSignUp = async () => {
    // Auto-satisfy first_name / last_name / initial password when Google OAuth transfers to a new SignUp
    try {
      if (signUp && signUp.status === "missing_requirements" && typeof signUp.update === "function") {
        const missing = signUp.missingFields || [];
        const allowedAutoFields = new Set([
          "first_name",
          "last_name",
          "firstName",
          "lastName",
          "password",
        ]);
        const canAutoComplete =
          missing.length > 0 && missing.every((f) => allowedAutoFields.has(f));

        if (canAutoComplete) {
          setStatusText("Setting up your scholar workspace…");
          const payload: Record<string, unknown> = {};
          if (missing.includes("first_name") || missing.includes("firstName")) {
            payload.firstName = signUp.firstName || "Scholar";
          }
          if (missing.includes("last_name") || missing.includes("lastName")) {
            payload.lastName = signUp.lastName || "Member";
          }
          if (missing.includes("password")) {
            payload.password = generateInitialOAuthSecret();
          }

          const upd = await signUp.update(payload);
          const nextStatus = signUp.status as string | null | undefined;
          if (!upd?.error && nextStatus === "complete" && typeof signUp.finalize === "function") {
            await signUp.finalize({
              navigate: ({ decorateUrl }) => {
                window.location.assign(decorateUrl("/app"));
              },
            });
            return;
          }
        }
      }
    } catch (err) {
      console.error("[sso-callback] Auto-complete sign-up fallback failed:", err);
    }
    window.location.assign("/sign-up");
  };

  const ModernSSOCallback = ClerkComponents.HandleSSOCallback;
  const LegacySSOCallback = ClerkComponents.AuthenticateWithRedirectCallback;

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="surface-card max-w-sm w-full p-7 text-center text-sm space-y-4" style={{ color: "var(--ink-muted)" }}>
        <p className="font-medium" style={{ color: "var(--ink)" }}>{statusText}</p>
        <div id="clerk-captcha" />
        {ModernSSOCallback ? (
          <ModernSSOCallback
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
              void handleNavigateToSignUp();
            }}
          />
        ) : (
          <LegacySSOCallback
            signInFallbackRedirectUrl="/app"
            signUpFallbackRedirectUrl="/app"
            signInForceRedirectUrl="/app"
            signUpForceRedirectUrl="/app"
          />
        )}

        {showManualFallback && (
          <div className="pt-3 space-y-2.5" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
            <p className="text-xs">Taking longer than expected?</p>
            <div className="flex flex-col gap-2">
              <Link href="/app" className="btn-ink text-xs py-2">
                Continue to Study Hub
              </Link>
              <Link href="/sign-in" className="btn-outline text-xs py-2">
                Return to Sign-In
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
