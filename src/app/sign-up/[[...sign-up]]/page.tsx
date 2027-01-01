"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, useClerk, useSignUp, useSignIn } from "@clerk/nextjs";
import { BookCheck, Eye, EyeOff, ArrowRight, LogOut } from "lucide-react";
import { DevFooter } from "@/components/DevFooter";
import { ThemePickerDropdown } from "@/components/ThemeProvider";

function isAlreadySignedInMsg(msg?: string) {
  return Boolean(msg && msg.toLowerCase().includes("already signed in"));
}

interface ClerkErrorItem {
  longMessage?: string;
  message?: string;
}

interface Core3SignUp {
  status?: string | null;
  password: (params: {
    emailAddress: string;
    password: string;
    firstName?: string;
    lastName?: string;
  }) => Promise<{ error?: ClerkErrorItem | null }>;
  verifications: {
    sendEmailCode: () => Promise<{ error?: ClerkErrorItem | null }>;
    verifyEmailCode: (params: { code: string }) => Promise<{ error?: ClerkErrorItem | null }>;
  };
  finalize: (params?: {
    navigate?: (opts: { decorateUrl: (url: string) => string }) => void | Promise<void>;
  }) => Promise<{ error?: ClerkErrorItem | null }>;
}

interface Core3SignInForSSO {
  firstFactorVerification?: {
    externalVerificationRedirectURL?: URL | string | null;
  } | null;
  reset?: () => void | Promise<unknown>;
  sso?: (params: {
    strategy: "oauth_google";
    redirectUrl: string;
    redirectCallbackUrl: string;
  }) => Promise<{ error?: ClerkErrorItem | null }>;
  authenticateWithRedirect?: (params: {
    strategy: "oauth_google";
    redirectUrl: string;
    redirectUrlComplete: string;
  }) => Promise<unknown>;
}

export default function SignUpPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const signUpHook = useSignUp() as unknown as {
    signUp?: Core3SignUp;
    errors?: { global?: ClerkErrorItem[] };
    fetchStatus?: string;
  };
  const signUp = signUpHook.signUp;
  const errors = signUpHook.errors;
  const fetchStatus = signUpHook.fetchStatus;
  const { signIn } = useSignIn() as unknown as { signIn?: Core3SignInForSSO };

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [googleRedirecting, setGoogleRedirecting] = useState(false);
  const [fromLaunchEmail, setFromLaunchEmail] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const qEmail = sp.get("email");
    const qName = sp.get("name");
    if (qEmail) setEmail(qEmail);
    if (qName) setFullName(qName);
    if (sp.get("from") === "launch" || qEmail) setFromLaunchEmail(true);
  }, []);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      window.location.replace("/app");
    }
  }, [isLoaded, isSignedIn]);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");

    const parts = fullName.trim().split(/\s+/);
    const firstName = parts[0] || "";
    const lastName = parts.slice(1).join(" ") || "";

    if (!signUp) return;

    try {
      const { error } = await signUp.password({
        emailAddress: email.trim(),
        password,
        firstName,
        lastName,
      });

      if (error) {
        const msg = error.longMessage || error.message || "Could not create account.";
        if (isAlreadySignedInMsg(msg)) {
          window.location.assign("/app");
          return;
        }
        setLocalError(msg);
        return;
      }

      if (signUp.status === "complete") {
        await signUp.finalize({
          navigate: async ({ decorateUrl }) => {
            window.location.assign(decorateUrl("/app"));
          },
        });
        return;
      }

      await signUp.verifications.sendEmailCode();
      setVerifying(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Could not create account.";
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");

    if (!signUp) return;

    try {
      const { error } = await signUp.verifications.verifyEmailCode({ code: code.trim() });
      if (error) {
        const msg = error.longMessage || error.message || "Invalid verification code.";
        if (isAlreadySignedInMsg(msg)) {
          window.location.assign("/app");
          return;
        }
        setLocalError(msg);
        return;
      }

      if (signUp.status === "complete") {
        await signUp.finalize({
          navigate: async ({ decorateUrl }) => {
            window.location.assign(decorateUrl("/app"));
          },
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Verification failed.";
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
    }
  };

  const handleGoogleSignUp = async () => {
    setLocalError("");
    if (!signIn) return;
    setGoogleRedirecting(true);
    const watchdog = window.setTimeout(() => {
      setGoogleRedirecting(false);
      setLocalError("Google redirect did not open. Please try again or create your account with email below.");
    }, 8000);

    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "https://studyhub.nifesfutminna.com.ng";
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("nifes_auth_origin", "/sign-up");
      }
      if (typeof signIn.sso === "function") {
        const res = await signIn.sso({
          strategy: "oauth_google",
          redirectUrl: `${origin}/app`,
          redirectCallbackUrl: `${origin}/sso-callback`,
        });
        if (res?.error) {
          window.clearTimeout(watchdog);
          setGoogleRedirecting(false);
          const msg =
            res.error.longMessage ||
            res.error.message ||
            "Google sign-up could not start. Please create your account with email below.";
          if (isAlreadySignedInMsg(msg)) {
            window.location.assign("/app");
            return;
          }
          setLocalError(msg);
          return;
        }
        const extUrl = signIn.firstFactorVerification?.externalVerificationRedirectURL;
        if (extUrl) {
          window.setTimeout(() => {
            window.location.assign(String(extUrl));
          }, 150);
          return;
        }
      } else if (typeof signIn.authenticateWithRedirect === "function") {
        await signIn.authenticateWithRedirect({
          strategy: "oauth_google",
          redirectUrl: `${origin}/sso-callback`,
          redirectUrlComplete: `${origin}/app`,
        });
      }
    } catch (err: unknown) {
      window.clearTimeout(watchdog);
      setGoogleRedirecting(false);
      const msg = err instanceof Error ? err.message : "Google sign-up failed.";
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
                Your account session is already active. Continue to your Study Hub dashboard or sign out to create a
                different account.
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
                  onClick={() => signOut({ redirectUrl: "/sign-up" })}
                  className="btn-outline w-full py-2.5"
                >
                  <LogOut className="w-4 h-4" /> Sign Out &amp; Switch Account
                </button>
              </div>
            </div>
          ) : verifying ? (
            <>
              <div>
                <h1 className="font-serif-editorial text-2xl font-semibold">Verify Your Email</h1>
                <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
                  Enter the 6-digit verification code sent to <strong>{email}</strong>.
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

              <form onSubmit={handleVerify} className="space-y-4">
                <div>
                  <label className="field-label" htmlFor="verifyCode">Verification Code</label>
                  <input
                    id="verifyCode"
                    type="text"
                    required
                    placeholder="123456"
                    className="field-input font-mono-code tracking-widest text-center text-lg"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>
                <button type="submit" disabled={busy} className="btn-ink w-full py-2.5">
                  {busy ? "Verifying…" : "Verify & Enter Study Hub"}
                </button>
              </form>
            </>
          ) : (
            <>
              <div>
                <h1 className="font-serif-editorial text-2xl font-semibold">
                  {fromLaunchEmail ? "Activate Your Account" : "Create Your Account"}
                </h1>
                <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
                  {fromLaunchEmail
                    ? "Your pre-registration saved your spot without a password. Set a password below (or tap Continue with Google) to enter Study Hub."
                    : "Join NIFES FUT Minna scholars. You'll select your academic level right after signing up."}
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
                onClick={handleGoogleSignUp}
                className="btn-outline w-full py-2.5"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {googleRedirecting ? "Connecting to Google…" : "Continue with Google"}
              </button>

              <div className="flex items-center gap-3 text-xs" style={{ color: "var(--ink-muted)" }}>
                <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
                <span>or sign up with email</span>
                <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
              </div>

              <form onSubmit={handleSignUp} className="space-y-4">
                <div>
                  <label className="field-label" htmlFor="signUpName">Full Name</label>
                  <input
                    id="signUpName"
                    type="text"
                    required
                    autoComplete="name"
                    placeholder="e.g. Ayomide Olajide"
                    className="field-input"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="signUpEmail">Email Address</label>
                  <input
                    id="signUpEmail"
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
                  <label className="field-label" htmlFor="signUpPass">Password</label>
                  <div className="relative">
                    <input
                      id="signUpPass"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      placeholder="At least 8 characters"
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

                <div id="clerk-captcha" />

                <button type="submit" disabled={busy} className="btn-ink w-full py-2.5">
                  {busy ? "Creating account…" : "Create Free Account"}
                </button>
              </form>

              <p className="text-center text-xs pt-2" style={{ color: "var(--ink-muted)" }}>
                Already have an account?{" "}
                <Link href="/sign-in" className="font-semibold underline" style={{ color: "var(--sage)" }}>
                  Sign in
                </Link>
              </p>
            </>
          )}
        </div>

        <DevFooter compact />
      </div>
    </div>
  );
}
