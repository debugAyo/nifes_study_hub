"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, useClerk, useSignIn } from "@clerk/nextjs";
import { BookCheck, Eye, EyeOff, ArrowRight, LogOut, ShieldCheck } from "lucide-react";
import { DevFooter } from "@/components/DevFooter";
import { ThemePickerDropdown } from "@/components/ThemeProvider";

function isAlreadySignedInMsg(msg?: string) {
  return Boolean(msg && msg.toLowerCase().includes("already signed in"));
}

export function SignInForm({ variant = "scholar" }: { variant?: "scholar" | "admin" }) {
  const isAdminPortal = variant === "admin";
  const selfPath = isAdminPortal ? "/admin-login" : "/sign-in";

  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { signIn, errors, fetchStatus } = useSignIn();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      window.location.replace("/app");
    }
  }, [isLoaded, isSignedIn]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");

    try {
      const { error } = await signIn.password({
        emailAddress: email.trim(),
        password,
      });

      if (error) {
        const msg = error.longMessage || error.message || "Incorrect email or password.";
        if (isAlreadySignedInMsg(msg)) {
          window.location.assign("/app");
          return;
        }
        setLocalError(msg);
        return;
      }

      if (signIn.status === "complete") {
        await signIn.finalize({
          navigate: async ({ decorateUrl }) => {
            const url = decorateUrl("/app");
            window.location.assign(url);
          },
        });
      } else {
        setLocalError("Additional verification is required. Please check your email.");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unable to sign in. Please try again.";
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError("");
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const res = await signIn.sso({
        strategy: "oauth_google",
        redirectUrl: `${origin}/app`,
        redirectCallbackUrl: `${origin}/sso-callback`,
      });
      if (res?.error) {
        const msg =
          res.error.longMessage ||
          res.error.message ||
          "Google sign-in failed. Make sure you are on studyhub.nifesfutminna.com.ng.";
        if (isAlreadySignedInMsg(msg)) {
          window.location.assign("/app");
          return;
        }
        setLocalError(msg);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Google sign-in failed.";
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
    }
  };

  const busy = fetchStatus === "fetching";
  const displayError = localError || errors?.global?.[0]?.message || "";

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span
              className="w-9 h-9 rounded-xs inline-flex items-center justify-center"
              style={{
                backgroundColor: "var(--sage-light)",
                color: "var(--sage)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              <BookCheck className="w-5 h-5" />
            </span>
            <span className="font-bold text-lg">
              NIFES{" "}
              <span className="font-serif-editorial italic font-normal" style={{ color: "var(--sage)" }}>
                Study Hub
              </span>
            </span>
          </Link>
          <ThemePickerDropdown />
        </div>

        <div className="surface-card p-7 space-y-5">
          {isLoaded && isSignedIn ? (
            <div className="space-y-4 text-center py-2">
              <h1 className="font-serif-editorial text-2xl font-semibold">You&apos;re Signed In</h1>
              <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                Your session is already active. Continue straight to your Study Hub dashboard or sign out to switch
                accounts.
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => window.location.assign("/app")}
                  className="btn-ink w-full py-2.5"
                >
                  Open Study Hub <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => signOut({ redirectUrl: selfPath })}
                  className="btn-outline w-full py-2.5"
                >
                  <LogOut className="w-4 h-4" /> Sign Out &amp; Switch Account
                </button>
              </div>
            </div>
          ) : (
            <>
              <div>
                {isAdminPortal && (
                  <span
                    className="font-mono-code text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs inline-flex items-center gap-1.5 mb-2.5"
                    style={{
                      backgroundColor: "var(--amber-light)",
                      color: "var(--amber)",
                    }}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Executive &amp; Academic Admin Portal
                  </span>
                )}
                <h1 className="font-serif-editorial text-2xl font-semibold">
                  {isAdminPortal ? "Admin Sign In" : "Welcome Back"}
                </h1>
                <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
                  {isAdminPortal
                    ? "Sign in with your authorized NIFES executive or academic admin account."
                    : "Sign in to access past questions, CBT practice tests, and course materials."}
                </p>
              </div>

              {displayError && (
                <div
                  className="p-3 rounded-xs text-xs font-medium"
                  style={{
                    backgroundColor: "var(--red-light)",
                    color: "var(--red)",
                    border: "1px solid var(--red)",
                  }}
                >
                  {displayError}
                </div>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="btn-outline w-full py-2.5"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3 text-xs" style={{ color: "var(--ink-muted)" }}>
                <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
                <span>or sign in with email</span>
                <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="field-label" htmlFor="signInEmail">Email Address</label>
                  <input
                    id="signInEmail"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="field-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="signInPass">Password</label>
                  <div className="relative">
                    <input
                      id="signInPass"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="field-input pr-10"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                      style={{ color: "var(--ink-muted)" }}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={busy} className="btn-ink w-full py-2.5">
                  {busy ? "Signing in…" : isAdminPortal ? "Sign In to Admin Hub" : "Sign In"}
                </button>
              </form>

              {!isAdminPortal && (
                <p className="text-center text-xs pt-2" style={{ color: "var(--ink-muted)" }}>
                  Don&apos;t have an account?{" "}
                  <Link href="/sign-up" className="font-semibold underline" style={{ color: "var(--sage)" }}>
                    Create one
                  </Link>
                </p>
              )}
            </>
          )}
        </div>

        <DevFooter compact />
      </div>
    </div>
  );
}
