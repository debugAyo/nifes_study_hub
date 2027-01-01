"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, useClerk, useSignIn } from "@clerk/nextjs";
import {
  BookCheck,
  Eye,
  EyeOff,
  ArrowRight,
  LogOut,
  ShieldCheck,
  Mail,
  FileText,
  Clock,
  Calculator,
} from "lucide-react";
import { DevFooter } from "@/components/DevFooter";
import { ThemePickerDropdown } from "@/components/ThemeProvider";
import { toFriendlyError } from "@/lib/friendly-error";

interface ClerkErrorItem {
  longMessage?: string;
  message?: string;
  code?: string;
}

interface Core3SignIn {
  status?: string | null;
  firstFactorVerification?: {
    externalVerificationRedirectURL?: URL | string | null;
  } | null;
  reset?: () => void | Promise<unknown>;
  create: (params: { identifier: string; strategy?: string }) => Promise<{ error?: unknown }>;
  password: (params: { emailAddress: string; password: string }) => Promise<{ error?: unknown }>;
  sso?: (params: {
    strategy: "oauth_google";
    redirectUrl: string;
    redirectCallbackUrl: string;
  }) => Promise<{ error?: unknown }>;
  authenticateWithRedirect?: (params: {
    strategy: "oauth_google";
    redirectUrl: string;
    redirectUrlComplete: string;
  }) => Promise<unknown>;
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
  const clerkInstance = useClerk() as unknown as {
    signOut: (opts?: { redirectUrl?: string }) => Promise<void>;
    client?: {
      signIn?: {
        firstFactorVerification?: {
          externalVerificationRedirectURL?: URL | string | null;
        } | null;
        authenticateWithRedirect?: (params: {
          strategy: "oauth_google";
          redirectUrl: string;
          redirectUrlComplete: string;
        }) => Promise<unknown>;
      };
    };
  };
  const { signOut } = clerkInstance;
  const signInHook = useSignIn() as unknown as Core3UseSignInReturn;
  const signIn = signInHook.signIn;
  const errors = signInHook.errors;
  const fetchStatus = signInHook.fetchStatus;

  const [mode, setMode] = useState<"code" | "password" | "verify">("password");
  const [identifier, setIdentifier] = useState("");
  const [resolvedEmailState, setResolvedEmailState] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState("");
  const [infoNotice, setInfoNotice] = useState("");
  const [googleRedirecting, setGoogleRedirecting] = useState(false);
  const [resolvingId, setResolvingId] = useState(false);
  const [enteringHub, setEnteringHub] = useState(false);
  const [lastAuthMethod, setLastAuthMethod] = useState<"google" | "password" | null>(null);

  // Restore last used login method and username for 1-tap convenience
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const method = window.localStorage.getItem("nifes_last_auth_method");
      if (method === "google" || method === "password") {
        setLastAuthMethod(method);
      }
      const savedUser = window.localStorage.getItem("nifes_last_username");
      if (savedUser) {
        setIdentifier((prev) => prev || savedUser);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const rememberAuthPreference = (method: "google" | "password", userOrEmail?: string) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem("nifes_last_auth_method", method);
      if (userOrEmail && userOrEmail.trim()) {
        window.localStorage.setItem("nifes_last_username", userOrEmail.trim());
      }
    } catch {
      // ignore storage errors
    }
  };

  // Subtle live study pill rotation on the pre-login showcase
  const [activePillar, setActivePillar] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      setActivePillar((p) => (p + 1) % 3);
    }, 2800);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      setEnteringHub(true);
      window.location.replace("/app");
    }
  }, [isLoaded, isSignedIn]);

  // Reset Google button loading state if browser restores page from Back/Forward cache
  useEffect(() => {
    const onPageShow = () => setGoogleRedirecting(false);
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const resetSignInAttempt = async () => {
    if (!signIn || typeof signIn.reset !== "function") return;
    try {
      await Promise.resolve(signIn.reset());
    } catch {
      // Ignore reset errors
    }
  };

  const resolveToEmail = async (rawInput: string): Promise<{ email: string | null; error?: string }> => {
    const clean = rawInput.trim();
    if (!clean) return { email: null, error: "Please enter your username or email address." };
    if (clean.includes("@")) return { email: clean.toLowerCase() };

    setResolvingId(true);
    try {
      const res = await fetch("/api/auth/resolve-identifier", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: clean }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.email) {
        return {
          email: null,
          error: toFriendlyError(
            json.error,
            "We could not find an account with that username. Check your spelling or use your email address."
          ),
        };
      }
      return { email: String(json.email) };
    } catch {
      return {
        email: null,
        error: "Something went wrong on our end — we are working on it. Please try again in a moment.",
      };
    } finally {
      setResolvingId(false);
    }
  };

  const sendOtpToEmail = async (targetEmail: string, autoFallbackNotice?: string) => {
    if (!signIn) {
      setLocalError("Sign-in service is still preparing. Please try again in a second.");
      return;
    }

    await resetSignInAttempt();

    const createRes = await signIn.create({ identifier: targetEmail });
    if (createRes?.error) {
      const msg = extractClerkError(createRes.error, "Could not find an account for that email.");
      if (isAlreadySignedInMsg(msg)) {
        setEnteringHub(true);
        window.location.assign("/app");
        return;
      }
      setLocalError(toFriendlyError(msg));
      return;
    }

    const sendRes = await signIn.emailCode.sendCode();
    if (sendRes?.error) {
      setLocalError(
        toFriendlyError(
          extractClerkError(sendRes.error, "Could not send a sign-in code right now.")
        )
      );
      return;
    }

    setResolvedEmailState(targetEmail);
    setLocalError("");
    setInfoNotice(
      autoFallbackNotice || `We sent a 6-digit verification code to ${targetEmail}.`
    );
    setCode("");
    setMode("verify");
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");
    setInfoNotice("");

    if (!signIn) {
      setLocalError("Sign-in service is still loading. Please wait a moment.");
      return;
    }

    const resolved = await resolveToEmail(identifier);
    if (!resolved.email) {
      setLocalError(resolved.error || "Please enter a valid username or email.");
      return;
    }

    const cleanEmail = resolved.email;
    setResolvedEmailState(cleanEmail);

    try {
      await resetSignInAttempt();

      const { error } = await signIn.password({
        emailAddress: cleanEmail,
        password,
      });

      if (error) {
        const msg = extractClerkError(error, "Incorrect username/email or password.");
        if (isAlreadySignedInMsg(msg)) {
          setEnteringHub(true);
          window.location.assign("/app");
          return;
        }
        if (isStrategyMismatchMsg(msg)) {
          await sendOtpToEmail(
            cleanEmail,
            `You have not set a password yet (Google account). Enter this one-time code to sign in, then set a permanent username and password inside Scholar Profile.`
          );
          return;
        }
        setLocalError(toFriendlyError(msg));
        return;
      }

      if (signIn.status === "complete") {
        rememberAuthPreference("password", identifier.trim() || cleanEmail);
        setEnteringHub(true);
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
          toFriendlyError(
            extractClerkError(sendRes.error, "Additional verification is required.")
          )
        );
        return;
      }
      setInfoNotice(`New browser check: enter the 6-digit code sent to ${cleanEmail}.`);
      setCode("");
      setMode("verify");
    } catch (err: unknown) {
      const msg = extractClerkError(err, "Unable to sign in right now.");
      if (isAlreadySignedInMsg(msg)) {
        setEnteringHub(true);
        window.location.assign("/app");
        return;
      }
      if (isStrategyMismatchMsg(msg)) {
        await sendOtpToEmail(
          cleanEmail,
          `You have not set a password yet (Google account). Enter this one-time code to sign in, then set a permanent username and password inside Scholar Profile.`
        ).catch(() => setLocalError(toFriendlyError(msg)));
        return;
      }
      setLocalError(toFriendlyError(msg));
    }
  };

  const handleRequestEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError("");
    setInfoNotice("");

    const resolved = await resolveToEmail(identifier);
    if (!resolved.email) {
      setLocalError(resolved.error || "Please enter your email or username.");
      return;
    }

    try {
      await sendOtpToEmail(resolved.email);
    } catch (err: unknown) {
      const msg = extractClerkError(err, "Unable to send verification code.");
      if (isAlreadySignedInMsg(msg)) {
        setEnteringHub(true);
        window.location.assign("/app");
        return;
      }
      setLocalError(toFriendlyError(msg));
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
          setEnteringHub(true);
          window.location.assign("/app");
          return;
        }
        setLocalError(toFriendlyError(msg));
        return;
      }

      if (signIn.status === "complete") {
        setEnteringHub(true);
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
        setEnteringHub(true);
        window.location.assign("/app");
        return;
      }
      setLocalError(toFriendlyError(msg));
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError("");
    setInfoNotice("");

    if (!signIn) {
      setLocalError("Sign-in service is still loading. Please try again in a second.");
      return;
    }

    setGoogleRedirecting(true);
    const watchdog = window.setTimeout(() => {
      setGoogleRedirecting(false);
      setLocalError(
        "Google redirect took too long to respond. Please tap Continue with Google again, or sign in directly below with your username/email and password."
      );
    }, 8000);

    try {
      // Only reset if an incomplete email/password attempt is currently mid-step
      if (signIn.status === "needs_first_factor" || signIn.status === "needs_second_factor") {
        await resetSignInAttempt();
      }

      const origin =
        typeof window !== "undefined" ? window.location.origin : "https://studyhub.nifesfutminna.com.ng";
      const callbackUrl = `${origin}/sso-callback`;
      const targetUrl = `${origin}/app`;

      if (typeof window !== "undefined") {
        rememberAuthPreference("google");
        window.sessionStorage.setItem("nifes_auth_origin", selfPath);
      }

      if (typeof signIn.sso === "function") {
        const res = await signIn.sso({
          strategy: "oauth_google",
          redirectCallbackUrl: callbackUrl,
          redirectUrl: targetUrl,
        });

        if (res?.error) {
          window.clearTimeout(watchdog);
          setGoogleRedirecting(false);
          const msg = extractClerkError(
            res.error,
            "Google sign-in could not start. Please use your username/email and password below."
          );
          if (isAlreadySignedInMsg(msg)) {
            setEnteringHub(true);
            window.location.assign("/app");
            return;
          }
          setLocalError(toFriendlyError(msg));
          return;
        }

        // Fallback explicit browser redirect if Clerk populated externalVerificationRedirectURL without navigating
        const extUrl =
          signIn.firstFactorVerification?.externalVerificationRedirectURL ||
          clerkInstance.client?.signIn?.firstFactorVerification?.externalVerificationRedirectURL;
        if (extUrl) {
          window.setTimeout(() => {
            window.location.assign(String(extUrl));
          }, 150);
          return;
        }
      }

      const legacyFn =
        signIn.authenticateWithRedirect || clerkInstance.client?.signIn?.authenticateWithRedirect;
      if (typeof legacyFn === "function") {
        await legacyFn.call(clerkInstance.client?.signIn || signIn, {
          strategy: "oauth_google",
          redirectUrl: callbackUrl,
          redirectUrlComplete: targetUrl,
        });
      }
    } catch (err: unknown) {
      window.clearTimeout(watchdog);
      setGoogleRedirecting(false);
      const msg = extractClerkError(
        err,
        "Google sign-in is temporarily unavailable. Please sign in below with your username/email and password."
      );
      if (isAlreadySignedInMsg(msg)) {
        setEnteringHub(true);
        window.location.assign("/app");
        return;
      }
      setLocalError(toFriendlyError(msg));
    }
  };

  const formBusy = fetchStatus === "fetching" || resolvingId;
  const busy = formBusy;
  const clerkReady = Boolean(isLoaded && signIn);

  const fieldsMap = errors?.fields;
  const fieldErrorMsg = fieldsMap
    ? Object.keys(fieldsMap)
        .map((k) => fieldsMap[k]?.longMessage || fieldsMap[k]?.message)
        .find(Boolean)
    : undefined;

  const rawGlobalMsg =
    errors?.global?.[0]?.longMessage || errors?.global?.[0]?.message || fieldErrorMsg || "";

  const rawDisplayError =
    localError || (mode === "verify" && isStrategyMismatchMsg(rawGlobalMsg) ? "" : rawGlobalMsg);
  const displayError = rawDisplayError ? toFriendlyError(rawDisplayError) : "";

  if (enteringHub) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <div className="surface-card anim-fade-up max-w-sm w-full p-8 text-center space-y-4">
          <span
            className="w-12 h-12 rounded-xs inline-flex items-center justify-center mx-auto anim-float"
            style={{
              backgroundColor: "var(--sage-light)",
              color: "var(--sage)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            <BookCheck className="w-6 h-6" />
          </span>
          <div>
            <div
              className="font-mono-code text-[11px] uppercase tracking-widest mb-1"
              style={{ color: "var(--sage)" }}
            >
              Authenticated
            </div>
            <h1 className="font-serif-editorial text-2xl font-semibold">
              Opening Your Study Workspace…
            </h1>
          </div>
          <div
            className="h-1.5 w-full rounded-xs overflow-hidden"
            style={{ backgroundColor: "var(--paper-darker)" }}
          >
            <div
              className="h-full w-full anim-bar-grow"
              style={{ backgroundColor: "var(--sage)" }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between p-6">
      {/* Top Bar */}
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between">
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
            <span
              className="font-serif-editorial italic font-normal"
              style={{ color: "var(--sage)" }}
            >
              Study Hub
            </span>
          </span>
        </Link>
        <ThemePickerDropdown />
      </div>

      {/* Main Centered Split: Pre-Login Animated Showcase + Sign-In Card */}
      <div className="max-w-5xl w-full mx-auto my-8 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left: Live Animated Study Showcase (Desktop) */}
        <div className="hidden lg:flex lg:col-span-6 flex-col gap-6 pr-4">
          <div className="anim-fade-up" style={{ animationDelay: "0ms" }}>
            <span
              className="font-mono-code text-xs uppercase tracking-widest px-2.5 py-1 rounded-xs inline-flex items-center gap-2 mb-4"
              style={{
                backgroundColor: "var(--sage-light)",
                color: "var(--sage)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full anim-pulse-dot"
                style={{ backgroundColor: "var(--sage)" }}
              />
              NIFES FUTMinna · Study Hub
            </span>
            <h2 className="font-serif-editorial text-4xl font-semibold leading-tight">
              Your Calm Workspace for{" "}
              <span className="text-shimmer">Focused Exam Preparation</span>.
            </h2>
            <p className="text-sm mt-3 leading-relaxed" style={{ color: "var(--ink-soft)" }}>
              Sign in with Google, or use your username and password for instant one-step access across all devices.
            </p>
          </div>

          <div className="space-y-3">
            {[
              {
                icon: FileText,
                tag: "01 / ARCHIVE",
                title: "Departmental Past Questions & Notes",
                desc: "Peer-moderated exam papers and PDFs tailored to your level.",
              },
              {
                icon: Clock,
                tag: "02 / SIMULATOR",
                title: "Timed CBT Mock Sessions",
                desc: "Practice under real university exam timing with instant review.",
              },
              {
                icon: Calculator,
                tag: "03 / STUDY TOOLS",
                title: "CGPA Calculator & Focus Timer",
                desc: "Forecast semester grades and run distraction-free study blocks.",
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              const active = activePillar === idx;
              return (
                <div
                  key={item.tag}
                  className={`surface-card p-4 flex items-start gap-3.5 transition-all duration-500 ${
                    idx === 0 ? "anim-float-slow" : idx === 1 ? "anim-float" : "anim-float-fast"
                  }`}
                  style={{
                    borderColor: active ? "var(--sage)" : "var(--paper-ruled)",
                    transform: active ? "translateX(4px)" : undefined,
                  }}
                >
                  <span
                    className="w-8 h-8 rounded-xs inline-flex items-center justify-center shrink-0 mt-0.5 transition-colors"
                    style={{
                      backgroundColor: active ? "var(--sage)" : "var(--sage-light)",
                      color: active ? "var(--paper-bright)" : "var(--sage)",
                    }}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div>
                    <div
                      className="font-mono-code text-[10px] uppercase tracking-wider"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {item.tag}
                    </div>
                    <div className="font-semibold text-sm">{item.title}</div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--ink-soft)" }}>
                      {item.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Sign-In Form Card */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto">
          <div className="surface-card anim-fade-up p-7 space-y-5" style={{ animationDelay: "100ms" }}>
            {isLoaded && isSignedIn ? (
              <div className="space-y-4 text-center py-2">
                <h1 className="font-serif-editorial text-2xl font-semibold">You&apos;re Signed In</h1>
                <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                  Your session is active. Continue straight to your Study Hub dashboard or sign out to switch accounts.
                </p>
                <div className="flex flex-col gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEnteringHub(true);
                      window.location.assign("/app");
                    }}
                    className="btn-ink w-full py-2.5"
                  >
                    Open Study Hub <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut({ redirectUrl: selfPath })}
                    className="btn-outline w-full py-2.5"
                  >
                    <LogOut className="w-4 h-4" /> Sign Out &amp; Switch Account
                  </button>
                </div>
              </div>
            ) : mode === "verify" ? (
              <>
                <div>
                  <h1 className="font-serif-editorial text-2xl font-semibold">One-Time Verification</h1>
                  <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
                    Enter the 6-digit code sent to{" "}
                    <strong>{resolvedEmailState || identifier}</strong>.
                  </p>
                </div>

                {infoNotice && (
                  <div
                    className="p-3 rounded-xs text-xs font-medium leading-relaxed"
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
                    onClick={() =>
                      void sendOtpToEmail(resolvedEmailState || identifier.trim())
                    }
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
                      setMode("password");
                    }}
                    className="underline cursor-pointer"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Back to password sign-in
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
                      ? "Sign in with Google, or enter your username/email and password."
                      : "Sign in with Google, or enter your username/email and password."}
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
                  disabled={googleRedirecting || formBusy || !clerkReady}
                  onClick={handleGoogleSignIn}
                  className="btn-outline w-full py-2.5"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  {googleRedirecting
                    ? "Connecting to Google…"
                    : !clerkReady
                    ? "Preparing Sign-In…"
                    : "Continue with Google"}
                  {lastAuthMethod === "google" && !googleRedirecting && (
                    <span
                      className="ml-1.5 font-mono-code text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded-xs"
                      style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                    >
                      Last used
                    </span>
                  )}
                </button>

                <div
                  className="flex items-center gap-3 text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
                  <span>or sign in directly</span>
                  <div className="flex-1 h-px" style={{ backgroundColor: "var(--paper-ruled)" }} />
                </div>

                {mode === "code" ? (
                  <form onSubmit={handleRequestEmailCode} className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="field-label" htmlFor="signInEmailCode">
                          Username or Email Address
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setLocalError("");
                            setMode("password");
                          }}
                          className="text-[11px] underline mb-1 cursor-pointer"
                          style={{ color: "var(--sage)" }}
                        >
                          Use password instead
                        </button>
                      </div>
                      <input
                        id="signInEmailCode"
                        name="username"
                        type="text"
                        required
                        autoComplete="username"
                        placeholder="username or you@example.com"
                        className="field-input"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                      />
                    </div>

                    <button type="submit" disabled={busy || !clerkReady} className="btn-ink w-full py-2.5">
                      <Mail className="w-4 h-4" />
                      {busy ? "Sending Code…" : "Send One-Time Email Code"}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handlePasswordSubmit} className="space-y-4">
                    <div>
                      <label className="field-label" htmlFor="signInId">
                        Username or Email Address
                      </label>
                      <input
                        id="signInId"
                        name="username"
                        type="text"
                        required
                        autoComplete="username"
                        placeholder="e.g. debugayo or you@example.com"
                        className="field-input"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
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
                          style={{ color: "var(--ink-muted)" }}
                        >
                          Forgot / no password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="signInPass"
                          name="password"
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
                      {busy
                        ? "Signing in…"
                        : isAdminPortal
                        ? "Sign In to Admin Hub"
                        : "Sign In"}
                    </button>
                  </form>
                )}

                <div id="clerk-captcha" />

                {!isAdminPortal && (
                  <p className="text-center text-xs pt-2" style={{ color: "var(--ink-muted)" }}>
                    Don&apos;t have an account?{" "}
                    <Link
                      href="/sign-up"
                      className="font-semibold underline"
                      style={{ color: "var(--sage)" }}
                    >
                      Create one
                    </Link>
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <DevFooter compact />
    </div>
  );
}
