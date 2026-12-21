"use client";

import React, { useEffect, useState } from "react";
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

export default function SSOCallbackPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signUp } = ClerkComponents.useSignUp();
  const [statusText, setStatusText] = useState("Completing Google sign-in…");

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      window.location.replace("/app");
    }
  }, [isLoaded, isSignedIn]);

  const handleNavigateToSignUp = async () => {
    // If Google OAuth created a transfer SignUp missing only first_name / last_name, complete it automatically
    try {
      if (signUp && signUp.status === "missing_requirements") {
        const missing = signUp.missingFields || [];
        const canAutoFillName =
          missing.length > 0 &&
          missing.every((f) => f === "first_name" || f === "last_name" || f === "firstName" || f === "lastName");

        if (canAutoFillName && typeof signUp.update === "function") {
          setStatusText("Finalizing your scholar profile…");
          const upd = await signUp.update({
            firstName: signUp.firstName || "Scholar",
            lastName: signUp.lastName || "Member",
          });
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
      <div className="surface-card p-6 text-center text-sm space-y-3" style={{ color: "var(--ink-muted)" }}>
        <p>{statusText}</p>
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
      </div>
    </div>
  );
}
