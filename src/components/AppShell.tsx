"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton, useAuth, useClerk } from "@clerk/nextjs";
import {
  BookCheck,
  LayoutDashboard,
  Clock,
  FileText,
  PlusCircle,
  Timer,
  Calculator,
  BarChart3,
  User,
  Shield,
  Lock,
  Wifi,
  WifiOff,
} from "lucide-react";
import { ThemePickerDropdown } from "./ThemeProvider";
import { DevFooter } from "./DevFooter";
import { useToast } from "./ToastProvider";

export interface ScholarProfile {
  clerkId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  department: string | null;
  level: string;
  levelLocked: boolean;
  role: "user" | "admin" | "superuser";
  allowedLevels: string[];
}

interface ProfileContextValue {
  profile: ScholarProfile | null;
  loading: boolean;
  profileError: string | null;
  isAdmin: boolean;
  isSuperuser: boolean;
  canAccessLevel: (level: string) => boolean;
  refreshProfile: () => Promise<void>;
}

const ProfileContext = createContext<ProfileContextValue>({
  profile: null,
  loading: true,
  profileError: null,
  isAdmin: false,
  isSuperuser: false,
  canAccessLevel: () => false,
  refreshProfile: async () => {},
});

export function useScholarProfile() {
  return useContext(ProfileContext);
}

const LEVELS = ["100", "200", "300", "400", "500"];
const LEVEL_COLORS: Record<string, string> = {
  "100": "#31593c",
  "200": "#2b6cb0",
  "300": "#b8741a",
  "400": "#7c3aed",
  "500": "#b93829",
};

const SESSION_IDLE_MS = 15 * 60 * 1000;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { signOut } = useClerk();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<ScholarProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [onboardingLevel, setOnboardingLevel] = useState("100");
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  // Ensure every /api/* fetch carries a fresh Clerk Bearer JWT before rendering child pages
  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      setAuthReady(false);
      return;
    }
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
      if (urlStr.startsWith("/api/")) {
        let token = await getToken().catch(() => null);
        if (!token) {
          token = await getToken({ skipCache: true }).catch(() => null);
        }
        if (token) {
          const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
          if (!headers.has("Authorization")) {
            headers.set("Authorization", `Bearer ${token}`);
          }
          return origFetch(input, { ...init, headers });
        }
      }
      return origFetch(input, init);
    };
    setAuthReady(true);
    return () => {
      window.fetch = origFetch;
      setAuthReady(false);
    };
  }, [isLoaded, isSignedIn, getToken]);

  const refreshProfile = useCallback(async () => {
    if (!isLoaded || !isSignedIn) return;
    setProfileError(null);
    try {
      let token = await getToken().catch(() => null);
      if (!token) {
        token = await getToken({ skipCache: true }).catch(() => null);
      }
      let res = await fetch("/api/profile", {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (res.status === 401) {
        const freshToken = await getToken({ skipCache: true }).catch(() => null);
        if (freshToken) {
          res = await fetch("/api/profile", {
            headers: { Authorization: `Bearer ${freshToken}` },
          });
        }
      }
      if (res.ok) {
        const json = await res.json();
        setProfile(json.profile || null);
      } else {
        const errJson = await res.json().catch(() => ({}));
        const msg = errJson.error || `Failed to load scholar profile (HTTP ${res.status})`;
        setProfileError(msg);
        showToast("error", msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error loading profile";
      setProfileError(msg);
      showToast("error", msg);
    } finally {
      setLoading(false);
    }
  }, [isLoaded, isSignedIn, getToken, showToast]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      window.location.replace("/sign-in");
      return;
    }
    refreshProfile();
  }, [isLoaded, isSignedIn, refreshProfile]);

  // Network indicator
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  // 15-minute idle session timeout
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastReset = 0;

    const reset = () => {
      const now = Date.now();
      if (now - lastReset < 5000 && timer) return;
      lastReset = now;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        showToast("error", "Session expired after 15 minutes of inactivity.");
        signOut({ redirectUrl: "/sign-in" });
      }, SESSION_IDLE_MS);
    };

    reset();
    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [signOut, showToast]);

  const isAdmin = profile?.role === "admin" || profile?.role === "superuser";
  const isSuperuser = profile?.role === "superuser";

  const canAccessLevel = useCallback(
    (level: string) => {
      if (!profile) return true;
      if (profile.role === "admin" || profile.role === "superuser") return true;
      if (String(profile.level) === String(level)) return true;
      return Array.isArray(profile.allowedLevels) && profile.allowedLevels.map(String).includes(String(level));
    },
    [profile]
  );

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOnboarding(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ level: onboardingLevel }),
      });
      const json = await res.json();
      if (res.ok && json.profile) {
        setProfile(json.profile);
        showToast("success", `Workspace tailored for ${onboardingLevel} Level!`);
      } else {
        showToast("error", json.error || "Failed to save level.");
      }
    } finally {
      setSavingOnboarding(false);
    }
  };

  const navLinkClass = (href: string) => {
    const active = pathname === href;
    return {
      className:
        "flex items-center gap-2.5 px-3 py-2 text-sm rounded-xs transition-colors border-l-2",
      style: {
        borderLeftColor: active ? "var(--sage)" : "transparent",
        backgroundColor: active ? "var(--paper-darker)" : "transparent",
        color: active ? "var(--ink)" : "var(--ink-soft)",
        fontWeight: active ? 600 : 500,
      },
    };
  };

  const needsLevelOnboarding = Boolean(profile && !profile.levelLocked && !isAdmin);

  if (!isLoaded || !isSignedIn || !authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card p-6 text-center space-y-2">
          <div className="font-serif-editorial text-lg font-semibold">Loading NIFES Study Hub…</div>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Verifying your scholar session…
          </p>
        </div>
      </div>
    );
  }

  return (
    <ProfileContext.Provider
      value={{ profile, loading, profileError, isAdmin, isSuperuser, canAccessLevel, refreshProfile }}
    >
      <div className="min-h-screen flex flex-col">
        {/* Top Header */}
        <header
          className="sticky top-0 z-30 h-14 px-4 md:px-6 flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--paper-bright)",
            borderBottom: "1px solid var(--paper-ruled)",
          }}
        >
          <Link href="/app" className="flex items-center gap-2.5">
            <span
              className="w-8 h-8 rounded-xs inline-flex items-center justify-center"
              style={{
                backgroundColor: "var(--sage-light)",
                color: "var(--sage)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              <BookCheck className="w-4 h-4" />
            </span>
            <span className="font-bold text-sm md:text-base tracking-tight">
              NIFES{" "}
              <span className="font-serif-editorial italic font-normal" style={{ color: "var(--sage)" }}>
                Study Hub
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <Link
                href="/app/admin"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs font-mono-code text-xs font-semibold"
                style={{
                  backgroundColor: "var(--amber-light)",
                  border: "1px solid var(--paper-ruled)",
                  color: "var(--amber)",
                }}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Panel
              </Link>
            )}
            <span
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs font-mono-code text-xs"
              style={{
                backgroundColor: "var(--paper)",
                border: "1px solid var(--paper-ruled)",
                color: online ? "var(--sage)" : "var(--red)",
              }}
            >
              {online ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              {online ? "Online" : "Offline"}
            </span>
            <ThemePickerDropdown />
            <UserButton />
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 flex">
          {/* Desktop Sidebar */}
          <aside
            className="hidden md:flex flex-col w-60 shrink-0 p-4 gap-5"
            style={{
              backgroundColor: "var(--paper-bright)",
              borderRight: "1px solid var(--paper-ruled)",
            }}
          >
            <div>
              <div className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5" style={{ color: "var(--ink-muted)" }}>
                Overview
              </div>
              <Link href="/app" {...navLinkClass("/app")}>
                <LayoutDashboard className="w-4 h-4" /> Dashboard
              </Link>
              <Link href="/app/cbt" {...navLinkClass("/app/cbt")}>
                <Clock className="w-4 h-4" /> Practice Test (CBT)
              </Link>
            </div>

            <div>
              <div className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5" style={{ color: "var(--ink-muted)" }}>
                Library
              </div>
              {LEVELS.map((lvl) => {
                const allowed = canAccessLevel(lvl);
                const href = `/app/questions/${lvl}`;
                const active = pathname === href;
                if (!allowed) {
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() =>
                        showToast(
                          "error",
                          `${lvl} Level archive requires Admin approval. Submit a Level Upgrade Request in My Profile.`
                        )
                      }
                      className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-xs opacity-60 cursor-pointer text-left"
                      style={{ color: "var(--ink-muted)" }}
                      title={`${lvl} Level requires Admin approval`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: LEVEL_COLORS[lvl] }} />
                        {lvl} Level
                      </span>
                      <Lock className="w-3.5 h-3.5" />
                    </button>
                  );
                }
                return (
                  <Link
                    key={lvl}
                    href={href}
                    className="flex items-center justify-between px-3 py-2 text-sm rounded-xs border-l-2 transition-colors"
                    style={{
                      borderLeftColor: active ? "var(--sage)" : "transparent",
                      backgroundColor: active ? "var(--paper-darker)" : "transparent",
                      color: active ? "var(--ink)" : "var(--ink-soft)",
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: LEVEL_COLORS[lvl] }} />
                      {lvl} Level
                    </span>
                  </Link>
                );
              })}
              <Link href="/app/materials" {...navLinkClass("/app/materials")}>
                <FileText className="w-4 h-4" /> Materials
              </Link>
            </div>

            <div>
              <div className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5" style={{ color: "var(--ink-muted)" }}>
                Contribute
              </div>
              <Link href="/app/contribute" {...navLinkClass("/app/contribute")}>
                <PlusCircle className="w-4 h-4" /> Add Question / File
              </Link>
            </div>

            <div>
              <div className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5" style={{ color: "var(--ink-muted)" }}>
                Tools
              </div>
              <Link href="/app/tools/pomodoro" {...navLinkClass("/app/tools/pomodoro")}>
                <Timer className="w-4 h-4" /> Pomodoro Focus
              </Link>
              <Link href="/app/tools/calculator" {...navLinkClass("/app/tools/calculator")}>
                <Calculator className="w-4 h-4" /> Scientific Calculator
              </Link>
              <Link href="/app/tools/cgpa" {...navLinkClass("/app/tools/cgpa")}>
                <BarChart3 className="w-4 h-4" /> CGPA Calculator
              </Link>
            </div>

            <div>
              <div className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5" style={{ color: "var(--ink-muted)" }}>
                Account
              </div>
              <Link href="/app/profile" {...navLinkClass("/app/profile")}>
                <User className="w-4 h-4" /> My Profile
              </Link>
              {isAdmin && (
                <Link href="/app/admin" {...navLinkClass("/app/admin")}>
                  <Shield className="w-4 h-4" /> Admin Panel
                </Link>
              )}
            </div>
          </aside>

          {/* Main Content */}
          <main className="flex-1 min-w-0 p-4 md:p-8 max-w-6xl mx-auto w-full flex flex-col">
            <div className="flex-1">{children}</div>
            <DevFooter />
          </main>
        </div>

        {/* Mobile Bottom Nav */}
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 grid grid-cols-5 items-center text-[11px]"
          style={{
            backgroundColor: "var(--paper-bright)",
            borderTop: "1px solid var(--paper-ruled)",
          }}
        >
          <Link href="/app" className="flex flex-col items-center justify-center gap-0.5" style={{ color: pathname === "/app" ? "var(--sage)" : "var(--ink-muted)" }}>
            <LayoutDashboard className="w-4 h-4" /> Home
          </Link>
          <Link href={`/app/questions/${profile?.level || "100"}`} className="flex flex-col items-center justify-center gap-0.5" style={{ color: pathname.startsWith("/app/questions") ? "var(--sage)" : "var(--ink-muted)" }}>
            <BookCheck className="w-4 h-4" /> {profile?.level || "100"}L
          </Link>
          <Link href="/app/cbt" className="flex flex-col items-center justify-center gap-0.5" style={{ color: pathname === "/app/cbt" ? "var(--sage)" : "var(--ink-muted)" }}>
            <Clock className="w-4 h-4" /> CBT
          </Link>
          <Link href="/app/materials" className="flex flex-col items-center justify-center gap-0.5" style={{ color: pathname === "/app/materials" ? "var(--sage)" : "var(--ink-muted)" }}>
            <FileText className="w-4 h-4" /> Files
          </Link>
          <Link href="/app/profile" className="flex flex-col items-center justify-center gap-0.5" style={{ color: pathname === "/app/profile" ? "var(--sage)" : "var(--ink-muted)" }}>
            <User className="w-4 h-4" /> Profile
          </Link>
        </nav>

        {/* First-time Level Selection Onboarding Modal */}
        {needsLevelOnboarding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="surface-card max-w-md w-full p-6 shadow-2xl">
              <div className="font-mono-code text-xs uppercase tracking-wider mb-1" style={{ color: "var(--sage)" }}>
                Welcome to NIFES Study Hub
              </div>
              <h2 className="font-serif-editorial text-2xl font-semibold mb-2">
                Select Your Academic Level
              </h2>
              <p className="text-sm mb-5" style={{ color: "var(--ink-soft)" }}>
                Your dashboard, past questions, CBT simulator, and materials will be tailored strictly to your level.
                Future level upgrades require Admin approval.
              </p>
              <form onSubmit={handleCompleteOnboarding} className="space-y-4">
                <div>
                  <label className="field-label" htmlFor="onboardLevel">
                    Current Level
                  </label>
                  <select
                    id="onboardLevel"
                    className="field-input"
                    value={onboardingLevel}
                    onChange={(e) => setOnboardingLevel(e.target.value)}
                  >
                    {LEVELS.map((l) => (
                      <option key={l} value={l}>
                        {l} Level
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" disabled={savingOnboarding} className="btn-ink w-full">
                  {savingOnboarding ? "Saving…" : `Confirm ${onboardingLevel} Level Workspace`}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </ProfileContext.Provider>
  );
}
