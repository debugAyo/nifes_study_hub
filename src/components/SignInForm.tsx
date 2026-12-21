"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, useClerk, useSignIn } from "@clerk/nextjs";
import { BookCheck, Eye, EyeOff, ArrowRight, LogOut, ShieldCheck, Mail } from "lucide-react";
import { DevFooter } from "@/components/DevFooter";
import { ThemePickerDropdown } from "@/components/ThemeProvider";

interface ClerkErrorItem {
  longMessage?: string;
  message?: string;
  code?: string;
}

interface Core3SignIn {
  status?: string | null;
  reset?: () => void | Promise<unknown>;
  create: (params: { identifier: string; strategy?: string }) => Promise<{ error?: unknown }>;
  password: (params: { emailAddress: string; password: string }) => Promise<{ error?: unknown }>;
  sso: (params: {
    strategy: "oauth_google";
    redirectUrl: string;
    redirectCallbackUrl: string;
  }) => Promise<{ error?: unknown }>;
  emailCode: {
    sendCode: () => Promise<{ error?: unknown }>;
    verifyCode: (params: { code: string }) => Promise<{ error?: unknown }>;
  };
  finalize: (params?: {
    navigate?: (opts: { decorateUrl: (url: string) => string }) => void | Promise<void>;
  }) => Promise<{ error?: unknown }>;
}

interface Core3UseSignInReturn {
  signIn?: Core3SignIn;
  errors?: {
    global?: ClerkErrorItem[];
    fields?: Record<string, ClerkErrorItem | undefined>;
  };
  fetchStatus?: string;
}

function isAlreadySignedInMsg(msg?: string) {
  return Boolean(msg && msg.toLowerCase().includes("already signed in"));
}

function isStrategyMismatchMsg(msg?: string) {
  if (!msg) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes("verification strategy") ||
    lower.includes("strategy is not valid") ||
    lower.includes("password is not set") ||
    lower.includes("does not have a password") ||
    lower.includes("invalid strategy")
  );
}

function extractClerkError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object") {
    const maybe = err as {
      longMessage?: string;
      message?: string;
      errors?: ClerkErrorItem[];
    };
    if (maybe.longMessage) return maybe.longMessage;
    if (maybe.message) return maybe.message;
    const first = maybe.errors?.[0];
    if (first?.longMessage) return first.longMessage;
    if (first?.message) return first.message;
  }
  return fallback;
}

export function SignInForm({ variant = "scholar" }: { variant?: "scholar" | "admin" }) {
  const isAdminPortal = variant === "admin";
  const selfPath = isAdminPortal ? "/admin-login" : "/sign-in";

  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const signInHook = useSignIn() as unknown as Core3UseSignInReturn;
  const signIn = signInHook.signIn;
  const errors = signInHook.errors;
  const fetchStatus = signInHook.fetchStatus;

  const [mode, setMode] = useState<"code" | "password" | "verify">(
    isAdminPortal ? "code" : "password"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState("");
  const [infoNotice, setInfoNotice] = useState("");
  const [googleRedirecting, setGoogleRedirecting] = useState(false);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      window.location.replace("/app");
    }
  }, [isLoaded, isSignedIn]);

  const resetSignInAttempt = async () => {
    if (!signIn || typeof signIn.reset !== "function") return;
    try {
      await Promise.resolve(signIn.reset());
    } catch {
      // Ignore reset errors if no active attempt exists
    }
  };

  const sendOtpToEmail = async (targetEmail: string, autoFallbackNotice?: string) => {
    if (!signIn) {
      setLocalError("Authentication service is still loading. Please try again in a second.");
      return;
    }

    // Clear any stale/expired OAuth sign-in state so email_code is accepted cleanly
    await resetSignInAttempt();

    const createRes = await signIn.create({ identifier: targetEmail });
    if (createRes?.error) {
      const msg = extractClerkError(createRes.error, "Could not find an account for that email.");
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
      return;
    }

    const sendRes = await signIn.emailCode.sendCode();
    if (sendRes?.error) {
      setLocalError(
        extractClerkError(sendRes.error, "Could not send a sign-in code to this email.")
      );
      return;
    }

    setLocalError("");
    setInfoNotice(
      autoFallbackNotice || `We sent a 6-digit sign-in code to ${targetEmail}.`
    );
    setCode("");
    setMode("verify");
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");
    setInfoNotice("");

    if (!signIn) {
      setLocalError("Authentication service is still loading. Please wait a moment.");
      return;
    }

    const cleanEmail = email.trim();

    try {
      // Clear any leftover OAuth attempt before attempting password authentication
      await resetSignInAttempt();

      const { error } = await signIn.password({
        emailAddress: cleanEmail,
        password,
      });

      if (error) {
        const msg = extractClerkError(error, "Incorrect email or password.");
        if (isAlreadySignedInMsg(msg)) {
          window.location.assign("/app");
          return;
        }
        if (isStrategyMismatchMsg(msg)) {
          await sendOtpToEmail(
            cleanEmail,
            `Your account has no separate password set (Google/Email account). We sent a 6-digit sign-in code to ${cleanEmail} instead.`
          );
          return;
        }
        setLocalError(msg);
        return;
      }

      if (signIn.status === "complete") {
        await signIn.finalize({
          navigate: async ({ decorateUrl }) => {
            window.location.assign(decorateUrl("/app"));
          },
        });
        return;
      }

      const sendRes = await signIn.emailCode.sendCode();
      if (sendRes?.error) {
        setLocalError(
          extractClerkError(sendRes.error, "Additional verification is required.")
        );
        return;
      }
      setInfoNotice(`Enter the 6-digit verification code sent to ${cleanEmail}.`);
      setCode("");
      setMode("verify");
    } catch (err: unknown) {
      const msg = extractClerkError(err, "Unable to sign in. Please try again.");
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      if (isStrategyMismatchMsg(msg)) {
        await sendOtpToEmail(
          cleanEmail,
          `Your account has no separate password set (Google/Email account). We sent a 6-digit sign-in code to ${cleanEmail} instead.`
        ).catch(() => setLocalError(msg));
        return;
      }
      setLocalError(msg);
    }
  };

  const handleRequestEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");
    setInfoNotice("");
    try {
      await sendOtpToEmail(email.trim());
    } catch (err: unknown) {
      const msg = extractClerkError(err, "Unable to send verification code.");
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");

    if (!signIn) return;

    try {
      const { error } = await signIn.emailCode.verifyCode({ code: code.trim() });
      if (error) {
        const msg = extractClerkError(error, "Invalid or expired verification code.");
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
            window.location.assign(decorateUrl("/app"));
          },
        });
      } else {
        setLocalError("Sign-in requires an additional verification step.");
      }
    } catch (err: unknown) {
      const msg = extractClerkError(err, "Invalid or expired verification code.");
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError("");
    setInfoNotice("");

    if (!signIn) {
      setLocalError("Authentication service is still loading. Please try again in a second.");
      return;
    }

    setGoogleRedirecting(true);
    try {
      await resetSignInAttempt();
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("nifes_auth_origin", selfPath);
      }
      const res = await signIn.sso({
        strategy: "oauth_google",
        redirectUrl: "/app",
        redirectCallbackUrl: "/sso-callback",
      });
      if (res?.error) {
        setGoogleRedirecting(false);
        const msg = extractClerkError(
          res.error,
          "Google sign-in failed. Sign in below using a 6-digit email code."
        );
        if (isAlreadySignedInMsg(msg)) {
          window.location.assign("/app");
          return;
        }
        setLocalError(msg);
      }
    } catch (err: unknown) {
      setGoogleRedirecting(false);
      const msg = extractClerkError(
        err,
        "Google sign-in failed. Sign in below using a 6-digit email code."
      );
      if (isAlreadySignedInMsg(msg)) {
        window.location.assign("/app");
        return;
      }
      setLocalError(msg);
    }
  };

  const busy = fetchStatus === "fetching" || googleRedirecting;
  const clerkReady = Boolean(isLoaded && signIn);

  const fieldsMap = errors?.fields;
  const fieldErrorMsg = fieldsMap
    ? Object.keys(fieldsMap)
        .map((k) => fieldsMap[k]?.longMessage || fieldsMap[k]?.message)
        .find(Boolean)
    : undefined;

  const rawGlobalMsg =
    errors?.global?.[0]?.longMessage || errors?.global?.[0]?.message || fieldErrorMsg || "";

  const displayError =
    localError || (mode === "verify" && isStrategyMismatchMsg(rawGlobalMsg) ? "" : rawGlobalMsg);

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
          ) : mode === "verify" ? (
            <>
              <div>
                <h1 className="font-serif-editorial text-2xl font-semibold">Enter 6-Digit Code</h1>
                <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
                  Check your inbox for <strong>{email}</strong> and enter the verification code below.
                </p>
              </div>

              {infoNotice && (
                <div
                  className="p-3 rounded-xs text-xs font-medium"
                  style={{
                    backgroundColor: "var(--sage-light)",
                    color: "var(--sage)",
                    border: "1px solid var(--sage)",
                  }}
                >
                  {infoNotice}
                </div>
              )}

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

              <form onSubmit={handleVerifyCode} className="space-y-4">
                <div>
                  <label className="field-label" htmlFor="signInOtp">
                    Verification Code
                  </label>
                  <input
                    id="signInOtp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    placeholder="123456"
                    className="field-input font-mono-code tracking-widest text-center text-lg"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </div>

                <button type="submit" disabled={busy || !clerkReady} className="btn-ink w-full py-2.5">
                  {busy ? "Verifying…" : "Verify & Open Study Hub"}
                </button>
              </form>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendOtpToEmail(email.trim())}
                  className="underline cursor-pointer"
                  style={{ color: "var(--sage)" }}
                >
                  Resend code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocalError("");
                    setInfoNotice("");
                    setMode("code");
                  }}
                  className="underline cursor-pointer"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Change email or method
                </button>
              </div>
            </>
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
                    ? "Sign in with Google or receive a 6-digit sign-in code at your authorized admin email."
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
                disabled={busy || !clerkReady}
                onClick={handleGoogleSignIn}
                className="btn-outline w-full py-2.5"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {googleRedirecting
                  ? "Redirecting to Google…"
                  : !clerkReady
                  ? "Loading Sign-In…"
                  : "Continue with Google"}
              </button>

              <div className="flex items-center gap-3 text-xs" style={{ color: "var(--ink-muted)" }}>
                <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
                <span>or sign in with email</span>
                <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
              </div>

              {mode === "code" ? (
                <form onSubmit={handleRequestEmailCode} className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="field-label" htmlFor="signInEmailCode">
                        Email Address
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError("");
                          setMode("password");
                        }}
                        className="text-[11px] underline mb-1 cursor-pointer"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        Have a password?
                      </button>
                    </div>
                    <input
                      id="signInEmailCode"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="field-input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>

                  <button type="submit" disabled={busy || !clerkReady} className="btn-ink w-full py-2.5">
                    <Mail className="w-4 h-4" />
                    {busy ? "Sending 6-Digit Code…" : "Send 6-Digit Sign-In Code"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handlePasswordSubmit} className="space-y-4">
                  <div>
                    <label className="field-label" htmlFor="signInEmail">
                      Email Address
                    </label>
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
                    <div className="flex items-center justify-between">
                      <label className="field-label" htmlFor="signInPass">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError("");
                          setMode("code");
                        }}
                        className="text-[11px] underline mb-1 cursor-pointer"
                        style={{ color: "var(--sage)" }}
                      >
                        Use email code (no password)
                      </button>
                    </div>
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

                  <button type="submit" disabled={busy || !clerkReady} className="btn-ink w-full py-2.5">
                    {busy ? "Signing in…" : isAdminPortal ? "Sign In to Admin Hub" : "Sign In"}
                  </button>
                </form>
              )}

              <div id="clerk-captcha" />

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
