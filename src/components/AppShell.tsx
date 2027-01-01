"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import {
  BookCheck,
  LayoutDashboard,
  Clock,
  FileText,
  PlusCircle,
  Timer,
  Calculator,
  BarChart3,
  Wrench,
  Layers,
  CalendarClock,
  User,
  Shield,
  Lock,
  Wifi,
  WifiOff,
  PanelLeft,
  ChevronDown,
  LogOut,
  Menu,
  X,
  ArrowLeft,
} from "lucide-react";
import { ThemePickerDropdown } from "./ThemeProvider";
import { DevFooter } from "./DevFooter";
import { useToast } from "./ToastProvider";
import { toFriendlyError } from "@/lib/friendly-error";

export interface ScholarProfile {
  clerkId: string;
  email: string;
  username?: string | null;
  fullName: string;
  avatarUrl: string | null;
  department: string | null;
  level: string;
  levelLocked: boolean;
  role: "user" | "admin" | "superuser";
  allowedLevels: string[];
  hasPassword?: boolean;
  onboarded?: boolean;
}

interface ProfileContextValue {
  profile: ScholarProfile | null;
  loading: boolean;
  profileError: string | null;
  isAdmin: boolean;
  isSuperuser: boolean;
  canAccessLevel: (level: string) => boolean;
  refreshProfile: (forceSync?: boolean) => Promise<void>;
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

// 2-hour cross-tab inactivity timeout with a 60-second interactive warning prompt
const SESSION_IDLE_MS = 2 * 60 * 60 * 1000;
const SESSION_WARN_MS = 60 * 1000;
const LAST_ACTIVE_STORAGE_KEY = "nifes_last_active_at";

function getProfileCacheKey(userId: string) {
  return `nifes_cached_profile_${userId}`;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const { user: clerkUser } = useUser();
  const { signOut } = useClerk();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<ScholarProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [online, setOnline] = useState(true);
  const [onboardingLevel, setOnboardingLevel] = useState("100");
  const [onboardingDepartment, setOnboardingDepartment] = useState("");
  const [onboardingUsername, setOnboardingUsername] = useState("");
  const [onboardingPassword, setOnboardingPassword] = useState("");
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [idleWarningSeconds, setIdleWarningSeconds] = useState<number | null>(null);

  const profileMenuRef = useRef<HTMLDivElement>(null);
  const sidebarHoverCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openSidebarHover = useCallback(() => {
    if (sidebarHoverCloseTimerRef.current) {
      clearTimeout(sidebarHoverCloseTimerRef.current);
      sidebarHoverCloseTimerRef.current = null;
    }
    setSidebarHovered(true);
  }, []);

  const scheduleCloseSidebarHover = useCallback(() => {
    if (sidebarHoverCloseTimerRef.current) {
      clearTimeout(sidebarHoverCloseTimerRef.current);
    }
    sidebarHoverCloseTimerRef.current = setTimeout(() => {
      setSidebarHovered(false);
      sidebarHoverCloseTimerRef.current = null;
    }, 180);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (window.sessionStorage.getItem("nifes_sidebar_pinned") === "1") {
        setSidebarPinned(true);
      }
    } catch {
      // ignore storage access issues
    }
    return () => {
      if (sidebarHoverCloseTimerRef.current) {
        clearTimeout(sidebarHoverCloseTimerRef.current);
      }
    };
  }, []);

  const toggleSidebarPin = useCallback(() => {
    setSidebarPinned((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          if (next) window.sessionStorage.setItem("nifes_sidebar_pinned", "1");
          else window.sessionStorage.removeItem("nifes_sidebar_pinned");
        } catch {
          // ignore
        }
      }
      if (!next) setSidebarHovered(false);
      return next;
    });
  }, []);

  // Instant 0ms hydration from sessionStorage cache so roles/Admin Panel never flicker on navigation or refresh
  useEffect(() => {
    if (!userId || typeof window === "undefined") return;
    try {
      const cached = window.sessionStorage.getItem(getProfileCacheKey(userId));
      if (cached) {
        const parsed = JSON.parse(cached) as ScholarProfile;
        if (parsed && parsed.clerkId === userId) {
          setProfile(parsed);
          setLoading(false);
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }, [userId]);

  // Close mobile drawer, unpinned hover sidebar & profile dropdown on route change
  useEffect(() => {
    setMobileDrawerOpen(false);
    setProfileMenuOpen(false);
    setSidebarHovered(false);
  }, [pathname]);

  // Close top-right profile menu on outside click or Escape
  useEffect(() => {
    if (!profileMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [profileMenuOpen]);

  // Ensure every /api/* fetch carries a fresh Clerk Bearer JWT before rendering child pages
  useEffect(() => {
    if (!isLoaded || !isSignedIn) {
      setAuthReady(false);
      return;
    }
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr =
        typeof input === "string"
          ? input
          : input instanceof URL
          ? input.pathname
          : input.url;
      if (urlStr.startsWith("/api/")) {
        let token = await getToken().catch(() => null);
        if (!token) {
          token = await getToken({ skipCache: true }).catch(() => null);
        }
        if (token) {
          const headers = new Headers(
            init?.headers || (input instanceof Request ? input.headers : undefined)
          );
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

  const refreshProfile = useCallback(
    async (forceSync = false) => {
      if (!isLoaded || !isSignedIn) return;
      setProfileError(null);
      try {
        let token = await getToken().catch(() => null);
        if (!token) {
          token = await getToken({ skipCache: true }).catch(() => null);
        }
        const url = forceSync ? "/api/profile?sync=1" : "/api/profile";
        let res = await fetch(url, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (res.status === 401) {
          const freshToken = await getToken({ skipCache: true }).catch(() => null);
          if (freshToken) {
            res = await fetch(url, {
              headers: { Authorization: `Bearer ${freshToken}` },
            });
          }
        }
        if (res.ok) {
          const json = await res.json();
          const nextProfile = (json.profile as ScholarProfile) || null;
          setProfile(nextProfile);
          if (nextProfile) {
            setOnboardingLevel(nextProfile.level || "100");
            setOnboardingDepartment(nextProfile.department || "");
            setOnboardingUsername(nextProfile.username || "");
          }
          if (nextProfile && userId && typeof window !== "undefined") {
            try {
              window.sessionStorage.setItem(
                getProfileCacheKey(userId),
                JSON.stringify(nextProfile)
              );
            } catch {
              // ignore storage quota
            }
          }
        } else {
          const errJson = await res.json().catch(() => ({}));
          const msg = toFriendlyError(errJson.error);
          setProfileError(msg);
          showToast("error", msg);
        }
      } catch (err) {
        const msg = toFriendlyError(err instanceof Error ? err.message : null);
        setProfileError(msg);
        showToast("error", msg);
      } finally {
        setLoading(false);
      }
    },
    [isLoaded, isSignedIn, userId, getToken, showToast]
  );

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      window.location.replace("/sign-in");
      return;
    }
    void refreshProfile(false);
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

  const recordActivity = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setIdleWarningSeconds(null);
  }, []);

  // 2-hour cross-tab idle session timeout with 60s countdown warning modal
  useEffect(() => {
    if (typeof window === "undefined") return;
    recordActivity();

    let lastWrite = Date.now();
    const onUserActivity = () => {
      const now = Date.now();
      if (now - lastWrite < 10_000) return;
      lastWrite = now;
      try {
        window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(now));
      } catch {
        // ignore
      }
      setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
    };

    const events = ["mousemove", "keydown", "click", "scroll", "touchstart"];
    events.forEach((e) => window.addEventListener(e, onUserActivity, { passive: true }));

    const interval = setInterval(() => {
      // Do not expire while actively on CBT or Pomodoro timer pages in a visible tab
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "visible" &&
        (pathname === "/app/cbt" || pathname === "/app/tools/pomodoro")
      ) {
        try {
          window.localStorage.setItem(LAST_ACTIVE_STORAGE_KEY, String(Date.now()));
        } catch {
          // ignore
        }
        return;
      }

      let lastActive = lastWrite;
      try {
        const stored = Number(window.localStorage.getItem(LAST_ACTIVE_STORAGE_KEY));
        if (Number.isFinite(stored) && stored > 0) {
          lastActive = stored;
        }
      } catch {
        // ignore
      }

      const elapsed = Date.now() - lastActive;
      const remaining = SESSION_IDLE_MS - elapsed;

      if (remaining <= 0) {
        clearInterval(interval);
        setIdleWarningSeconds(null);
        showToast("error", "Session locked after 2 hours of inactivity.");
        void signOut({ redirectUrl: "/sign-in" });
      } else if (remaining <= SESSION_WARN_MS) {
        setIdleWarningSeconds(Math.max(1, Math.ceil(remaining / 1000)));
      } else {
        setIdleWarningSeconds((prev) => (prev !== null ? null : prev));
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      events.forEach((e) => window.removeEventListener(e, onUserActivity));
    };
  }, [pathname, recordActivity, signOut, showToast]);

  const isAdmin = profile?.role === "admin" || profile?.role === "superuser";
  const isSuperuser = profile?.role === "superuser";

  const canAccessLevel = useCallback(
    (level: string) => {
      if (!profile) return true;
      if (profile.role === "admin" || profile.role === "superuser") return true;
      if (String(profile.level) === String(level)) return true;
      return (
        Array.isArray(profile.allowedLevels) &&
        profile.allowedLevels.map(String).includes(String(level))
      );
    },
    [profile]
  );

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOnboarding(true);
    try {
      const payload: Record<string, unknown> = {
        level: onboardingLevel,
        department: onboardingDepartment.trim(),
        onboarded: true,
      };
      if (onboardingUsername.trim()) {
        const cleanedUsername = onboardingUsername
          .trim()
          .replace(/^@+/, "")
          .replace(/\s+/g, "_")
          .toLowerCase();
        if (cleanedUsername.length > 0 && cleanedUsername.length < 3) {
          showToast("error", "Username must be at least 3 characters (or leave it blank).");
          setSavingOnboarding(false);
          return;
        }
        payload.username = cleanedUsername;
      }

      if (onboardingPassword.trim()) {
        if (onboardingPassword.trim().length < 8) {
          showToast("error", "Password must be at least 8 characters long (or leave it blank).");
          setSavingOnboarding(false);
          return;
        }
        const credRes = await fetch("/api/profile/credentials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: payload.username || "",
            newPassword: onboardingPassword.trim(),
          }),
        });
        const credJson = await credRes.json().catch(() => ({}));
        if (!credRes.ok) {
          showToast(
            "error",
            toFriendlyError(credJson.error, "Could not save your password right now.")
          );
          setSavingOnboarding(false);
          return;
        }
        if (typeof window !== "undefined") {
          try {
            const idForManager = String(payload.username || profile?.email || "");
            const win = window as unknown as {
              PasswordCredential?: new (data: {
                id: string;
                password: string;
                name?: string;
              }) => Credential;
            };
            if (idForManager && win.PasswordCredential && navigator.credentials?.store) {
              const cred = new win.PasswordCredential({
                id: idForManager,
                password: onboardingPassword.trim(),
                name: profile?.fullName || idForManager,
              });
              void navigator.credentials.store(cred).catch(() => {});
            }
            window.localStorage.setItem("nifes_last_auth_method", "password");
            if (idForManager) {
              window.localStorage.setItem("nifes_last_username", idForManager);
            }
          } catch {
            // Non-blocking on unsupported browsers
          }
        }
      }
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.profile) {
        setProfile(json.profile);
        if (userId && typeof window !== "undefined") {
          window.sessionStorage.setItem(
            getProfileCacheKey(userId),
            JSON.stringify(json.profile)
          );
        }
        showToast("success", `Welcome to NIFES Study Hub, ${displayFirstName}.`);
      } else {
        showToast(
          "error",
          toFriendlyError(json.error, "Could not complete welcome setup — we are working on it.")
        );
      }
    } catch {
      showToast("error", "Something went wrong on our end — we are working on it.");
    } finally {
      setSavingOnboarding(false);
    }
  };

  const handleSkipOnboarding = async () => {
    setSavingOnboarding(true);
    // Optimistically close right away so the user is never blocked
    const nextLocal = profile ? { ...profile, onboarded: true } : null;
    if (nextLocal) {
      setProfile(nextLocal);
      if (userId && typeof window !== "undefined") {
        try {
          window.sessionStorage.setItem(getProfileCacheKey(userId), JSON.stringify(nextLocal));
        } catch {
          // ignore
        }
      }
    }
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ onboarded: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.profile) {
        setProfile(json.profile);
        if (userId && typeof window !== "undefined") {
          window.sessionStorage.setItem(
            getProfileCacheKey(userId),
            JSON.stringify(json.profile)
          );
        }
      }
      showToast("success", `Welcome to NIFES Study Hub, ${displayFirstName}. You can update your profile anytime.`);
    } catch {
      // Already dismissed locally
    } finally {
      setSavingOnboarding(false);
    }
  };

  const navLinkClass = (href: string) => {
    const active = pathname === href;
    return {
      className: `flex items-center gap-2.5 px-3 py-2 text-sm rounded-xs transition-colors press-scale ${
        active ? "nav-link-active" : ""
      }`,
      style: {
        backgroundColor: active ? "var(--paper-darker)" : "transparent",
        color: active ? "var(--ink)" : "var(--ink-soft)",
        fontWeight: active ? 600 : 500,
      },
    };
  };

  const needsLevelOnboarding = Boolean(profile && !profile.onboarded);

  const displayFullName =
    profile?.fullName ||
    [clerkUser?.firstName, clerkUser?.lastName].filter(Boolean).join(" ") ||
    "Scholar";
  const displayFirstName = displayFullName.split(/\s+/)[0] || "Scholar";
  const displayEmail =
    profile?.email || clerkUser?.primaryEmailAddress?.emailAddress || "";
  const avatarUrl = profile?.avatarUrl || clerkUser?.imageUrl || null;
  const avatarInitial = displayFirstName.charAt(0).toUpperCase();
  const roleShortLabel = isSuperuser
    ? "Superuser"
    : isAdmin
    ? "Admin"
    : `${profile?.level || "100"}L`;
  const roleLongLabel = isSuperuser
    ? "Executive Superuser"
    : isAdmin
    ? "Academic Admin"
    : `${profile?.level || "100"} Level Scholar`;

  const renderSidebarLinks = () => (
    <>
      <div>
        <div
          className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5"
          style={{ color: "var(--ink-muted)" }}
        >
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
        <div
          className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5"
          style={{ color: "var(--ink-muted)" }}
        >
          Library
        </div>
        {LEVELS.map((lvl) => {
          const allowed = canAccessLevel(lvl);
          const href = `/app/questions/${lvl}`;
          const active = pathname === href;
          const isComingSoon = lvl !== "100";
          if (!allowed) {
            return (
              <button
                key={lvl}
                type="button"
                onClick={() =>
                  showToast(
                    "error",
                    isComingSoon
                      ? `${lvl} Level archive is coming soon — 100 Level First Semester is live first.`
                      : `${lvl} Level archive requires Admin approval. Submit a Level Upgrade Request in your Profile.`
                  )
                }
                className="w-full flex items-center justify-between px-3 py-2 text-sm rounded-xs opacity-65 cursor-pointer text-left"
                style={{ color: "var(--ink-muted)" }}
                title={
                  isComingSoon
                    ? `${lvl} Level archive coming soon`
                    : `${lvl} Level requires Admin approval`
                }
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: LEVEL_COLORS[lvl] }}
                  />
                  {lvl} Level
                </span>
                <span className="flex items-center gap-1.5">
                  {isComingSoon && (
                    <span
                      className="font-mono-code text-[9px] uppercase px-1.5 py-0.5 rounded-xs"
                      style={{
                        backgroundColor: "var(--paper-darker)",
                        color: "var(--ink-muted)",
                      }}
                    >
                      Soon
                    </span>
                  )}
                  <Lock className="w-3.5 h-3.5" />
                </span>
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
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: LEVEL_COLORS[lvl] }}
                />
                {lvl} Level
              </span>
              {isComingSoon ? (
                <span
                  className="font-mono-code text-[9px] uppercase px-1.5 py-0.5 rounded-xs"
                  style={{
                    backgroundColor: "var(--amber-light)",
                    color: "var(--amber)",
                  }}
                >
                  Soon
                </span>
              ) : (
                <span
                  className="font-mono-code text-[9px] uppercase px-1.5 py-0.5 rounded-xs"
                  style={{
                    backgroundColor: "var(--sage-light)",
                    color: "var(--sage)",
                  }}
                >
                  Live
                </span>
              )}
            </Link>
          );
        })}
        <Link href="/app/materials" {...navLinkClass("/app/materials")}>
          <FileText className="w-4 h-4" /> Files Library
        </Link>
      </div>

      <div>
        <div
          className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5"
          style={{ color: "var(--ink-muted)" }}
        >
          Contribute
        </div>
        <Link href="/app/contribute" {...navLinkClass("/app/contribute")}>
          <PlusCircle className="w-4 h-4" /> Add Question / File
        </Link>
      </div>

      <div>
        <div
          className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5"
          style={{ color: "var(--ink-muted)" }}
        >
          Tools
        </div>
        <Link href="/app/tools" {...navLinkClass("/app/tools")}>
          <Wrench className="w-4 h-4" /> All Tools
        </Link>
        <Link href="/app/tools/flashcards" {...navLinkClass("/app/tools/flashcards")}>
          <Layers className="w-4 h-4" /> Flashcards
        </Link>
        <Link href="/app/tools/planner" {...navLinkClass("/app/tools/planner")}>
          <CalendarClock className="w-4 h-4" /> Exam Planner
        </Link>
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

      {isAdmin && (
        <div>
          <div
            className="font-mono-code text-[11px] uppercase tracking-wider px-3 mb-1.5"
            style={{ color: "var(--amber)" }}
          >
            Administration
          </div>
          <Link href="/app/admin" {...navLinkClass("/app/admin")}>
            <Shield className="w-4 h-4" /> Admin Panel
          </Link>
        </div>
      )}
    </>
  );

  if (!isLoaded || !isSignedIn || !authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card p-6 text-center space-y-2">
          <div className="font-serif-editorial text-lg font-semibold">
            Loading NIFES Study Hub…
          </div>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Verifying your scholar session…
          </p>
        </div>
      </div>
    );
  }

  return (
    <ProfileContext.Provider
      value={{
        profile,
        loading,
        profileError,
        isAdmin,
        isSuperuser,
        canAccessLevel,
        refreshProfile,
      }}
    >
      <div className="min-h-screen flex flex-col overflow-x-clip">
        {/* Top Header */}
        <header
          className="sticky top-0 z-30 h-14 px-4 md:px-6 flex items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--paper-bright)",
            borderBottom: "1px solid var(--paper-ruled)",
          }}
        >
          <div className="flex items-center gap-2">
            {/* Desktop Sidebar Auto-Hide / Pin Toggle */}
            <button
              type="button"
              onClick={toggleSidebarPin}
              onMouseEnter={openSidebarHover}
              onMouseLeave={scheduleCloseSidebarHover}
              className="hidden md:inline-flex w-8 h-8 items-center justify-center rounded-xs cursor-pointer transition-colors"
              style={{
                border: "1px solid var(--paper-ruled)",
                backgroundColor: sidebarPinned ? "var(--sage-light)" : "var(--paper)",
                color: sidebarPinned ? "var(--sage)" : "var(--ink-soft)",
              }}
              title={
                sidebarPinned
                  ? "Unpin sidebar (auto-hide unless cursor is near left edge)"
                  : "Hover left edge to reveal menu, or click to pin open"
              }
              aria-label="Toggle navigation sidebar pin"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            {/* Mobile Drawer Toggle */}
            <button
              type="button"
              onClick={() => setMobileDrawerOpen((o) => !o)}
              className="md:hidden inline-flex w-8 h-8 items-center justify-center rounded-xs cursor-pointer"
              style={{
                border: "1px solid var(--paper-ruled)",
                backgroundColor: "var(--paper)",
                color: "var(--ink-soft)",
              }}
              aria-label="Open navigation menu"
            >
              {mobileDrawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            {/* Smart Back Button on Subpages */}
            {pathname !== "/app" && (
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.history.length > 1) {
                    router.back();
                  } else {
                    router.push("/app");
                  }
                }}
                className="inline-flex h-8 items-center gap-1 px-2 rounded-xs cursor-pointer text-xs font-medium transition-colors"
                style={{
                  border: "1px solid var(--paper-ruled)",
                  backgroundColor: "var(--paper)",
                  color: "var(--ink-soft)",
                }}
                aria-label="Go back"
                title="Go back"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Back</span>
              </button>
            )}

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
                <span
                  className="font-serif-editorial italic font-normal"
                  style={{ color: "var(--sage)" }}
                >
                  Study Hub
                </span>
              </span>
            </Link>
          </div>

          {/* Top-Right Controls + Scholar Profile Menu */}
          <div className="flex items-center gap-2.5">
            {isAdmin && (
              <Link
                href="/app/admin"
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs font-mono-code text-xs font-semibold"
                style={{
                  backgroundColor:
                    pathname === "/app/admin" ? "var(--amber)" : "var(--amber-light)",
                  border: "1px solid var(--paper-ruled)",
                  color: pathname === "/app/admin" ? "var(--paper-bright)" : "var(--amber)",
                }}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Panel
              </Link>
            )}

            <span
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xs font-mono-code text-xs"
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

            {/* Right-Hand Scholar Profile Dropdown */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xs cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    pathname === "/app/profile" ? "var(--paper-darker)" : "var(--paper)",
                  border: "1px solid var(--paper-ruled)",
                }}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
              >
                <span
                  className="w-7 h-7 rounded-full overflow-hidden inline-flex items-center justify-center font-serif-editorial text-xs font-semibold shrink-0"
                  style={{
                    backgroundColor: "var(--sage-light)",
                    color: "var(--sage)",
                    border: "1px solid var(--paper-ruled)",
                  }}
                >
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt={displayFullName}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    avatarInitial
                  )}
                </span>
                <span className="hidden sm:flex flex-col items-start leading-tight text-left">
                  <span className="text-xs font-semibold max-w-[110px] truncate">
                    {displayFirstName}
                  </span>
                  <span
                    className="font-mono-code text-[10px]"
                    style={{ color: isAdmin ? "var(--amber)" : "var(--sage)" }}
                  >
                    {roleShortLabel}
                  </span>
                </span>
                <ChevronDown
                  className="w-3.5 h-3.5"
                  style={{ color: "var(--ink-muted)" }}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 surface-card shadow-xl z-50 py-1.5"
                >
                  <div
                    className="px-3.5 py-2.5 mb-1"
                    style={{ borderBottom: "1px solid var(--paper-ruled)" }}
                  >
                    <div className="font-semibold text-sm truncate">{displayFullName}</div>
                    {displayEmail && (
                      <div
                        className="font-mono-code text-[11px] truncate mt-0.5"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {displayEmail}
                      </div>
                    )}
                    <span
                      className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-xs inline-block mt-1.5"
                      style={{
                        backgroundColor: isAdmin ? "var(--amber-light)" : "var(--sage-light)",
                        color: isAdmin ? "var(--amber)" : "var(--sage)",
                      }}
                    >
                      {roleLongLabel}
                    </span>
                  </div>

                  <Link
                    href="/app/profile"
                    role="menuitem"
                    className="flex items-center gap-2.5 px-3.5 py-2 text-sm transition-colors hover:opacity-80"
                    style={{
                      backgroundColor:
                        pathname === "/app/profile" ? "var(--paper-darker)" : "transparent",
                    }}
                  >
                    <User className="w-4 h-4" style={{ color: "var(--sage)" }} />
                    Scholar Profile
                  </Link>

                  {isAdmin && (
                    <Link
                      href="/app/admin"
                      role="menuitem"
                      className="flex items-center gap-2.5 px-3.5 py-2 text-sm transition-colors hover:opacity-80"
                      style={{
                        backgroundColor:
                          pathname === "/app/admin" ? "var(--paper-darker)" : "transparent",
                      }}
                    >
                      <Shield className="w-4 h-4" style={{ color: "var(--amber)" }} />
                      Admin Panel
                    </Link>
                  )}

                  <div
                    className="my-1"
                    style={{ borderTop: "1px solid var(--paper-ruled)" }}
                  />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      if (userId && typeof window !== "undefined") {
                        window.sessionStorage.removeItem(getProfileCacheKey(userId));
                      }
                      void signOut({ redirectUrl: "/" });
                    }}
                    className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-left cursor-pointer hover:opacity-80"
                    style={{ color: "var(--red)" }}
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Slide-Over Navigation Drawer */}
        {mobileDrawerOpen && (
          <div className="md:hidden fixed inset-0 top-14 z-40 flex">
            <div
              className="fixed inset-0 top-14 bg-black/40"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <aside
              className="relative z-10 w-64 max-w-[80vw] h-full overflow-y-auto p-4 flex flex-col gap-5 shadow-2xl"
              style={{
                backgroundColor: "var(--paper-bright)",
                borderRight: "1px solid var(--paper-ruled)",
              }}
            >
              {renderSidebarLinks()}
            </aside>
          </div>
        )}

        {/* Desktop Left-Edge Proximity Hover Trigger Strip */}
        {!sidebarPinned && (
          <div
            onMouseEnter={openSidebarHover}
            aria-hidden="true"
            className="hidden md:flex fixed left-0 top-14 bottom-0 w-5 z-30 items-center pl-1"
          >
            <span
              className="w-1 h-16 rounded-full transition-opacity opacity-55 hover:opacity-100"
              style={{ backgroundColor: "var(--paper-ruled)" }}
            />
          </div>
        )}

        {/* Desktop Auto-Reveal / Pinnable Left Sidebar */}
        <aside
          onMouseEnter={openSidebarHover}
          onMouseLeave={scheduleCloseSidebarHover}
          className={`hidden md:flex flex-col fixed left-0 top-14 w-64 p-4 gap-5 h-[calc(100vh-3.5rem)] overflow-y-auto z-40 transition-transform duration-200 ease-out ${
            sidebarPinned || sidebarHovered ? "translate-x-0" : "-translate-x-full pointer-events-none"
          }`}
          style={{
            backgroundColor: "var(--paper-bright)",
            borderRight: "1px solid var(--paper-ruled)",
            boxShadow:
              !sidebarPinned && sidebarHovered
                ? "10px 0 28px rgba(0, 0, 0, 0.12)"
                : "none",
          }}
        >
          <div
            className="flex items-center justify-between px-3 pb-2.5 text-[11px] font-mono-code"
            style={{
              borderBottom: "1px solid var(--paper-ruled)",
              color: "var(--ink-muted)",
            }}
          >
            <span>{sidebarPinned ? "Pinned Navigation" : "Quick Navigation"}</span>
            <button
              type="button"
              onClick={toggleSidebarPin}
              className="underline cursor-pointer"
              style={{ color: sidebarPinned ? "var(--sage)" : "var(--ink-soft)" }}
            >
              {sidebarPinned ? "Auto-Hide" : "Pin Open"}
            </button>
          </div>
          {renderSidebarLinks()}
        </aside>

        {/* Body */}
        <div className={`flex-1 flex min-w-0 transition-[padding] duration-200 ${sidebarPinned ? "md:pl-64" : ""}`}>
          {/* Main Content */}
          <main className="flex-1 min-w-0 p-4 md:p-8 pb-20 md:pb-8 max-w-6xl mx-auto w-full flex flex-col">
            <div
              key={pathname.startsWith("/app/tools") ? pathname : "app-main"}
              className={`flex-1 min-w-0 ${pathname.startsWith("/app/tools") ? "page-enter" : ""}`}
            >
              {children}
            </div>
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
          <Link
            href="/app"
            className="flex flex-col items-center justify-center gap-0.5"
            style={{ color: pathname === "/app" ? "var(--sage)" : "var(--ink-muted)" }}
          >
            <LayoutDashboard className="w-4 h-4" /> Home
          </Link>
          <Link
            href={`/app/questions/${profile?.level || "100"}`}
            className="flex flex-col items-center justify-center gap-0.5"
            style={{
              color: pathname.startsWith("/app/questions")
                ? "var(--sage)"
                : "var(--ink-muted)",
            }}
          >
            <BookCheck className="w-4 h-4" /> {profile?.level || "100"}L
          </Link>
          <Link
            href="/app/cbt"
            className="flex flex-col items-center justify-center gap-0.5"
            style={{ color: pathname === "/app/cbt" ? "var(--sage)" : "var(--ink-muted)" }}
          >
            <Clock className="w-4 h-4" /> CBT
          </Link>
          <Link
            href="/app/materials"
            className="flex flex-col items-center justify-center gap-0.5"
            style={{
              color: pathname === "/app/materials" ? "var(--sage)" : "var(--ink-muted)",
            }}
          >
            <FileText className="w-4 h-4" /> Files
          </Link>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen((o) => !o)}
            className="flex flex-col items-center justify-center gap-0.5 cursor-pointer"
            style={{ color: mobileDrawerOpen ? "var(--sage)" : "var(--ink-muted)" }}
          >
            <Menu className="w-4 h-4" /> More
          </button>
        </nav>

        {/* 60-Second Inactivity Warning Modal */}
        {idleWarningSeconds !== null && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <div className="surface-card max-w-sm w-full p-6 shadow-2xl space-y-4">
              <div
                className="font-mono-code text-xs uppercase tracking-wider"
                style={{ color: "var(--amber)" }}
              >
                Inactivity Notice
              </div>
              <h2 className="font-serif-editorial text-2xl font-semibold">
                Still Studying?
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                For your account security, your session will lock in{" "}
                <strong className="font-mono-code">{idleWarningSeconds}s</strong> due to
                inactivity.
              </p>
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={recordActivity}
                  className="btn-ink flex-1 justify-center py-2"
                >
                  Stay Signed In
                </button>
                <button
                  type="button"
                  onClick={() => void signOut({ redirectUrl: "/sign-in" })}
                  className="btn-outline py-2"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* First-Time Scholar Welcome Center */}
        {needsLevelOnboarding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
            <div className="surface-card anim-fade-up max-w-lg w-full p-6 md:p-7 shadow-2xl space-y-5 my-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div
                    className="font-mono-code text-[11px] uppercase tracking-widest mb-1.5 flex items-center gap-2"
                    style={{ color: "var(--sage)" }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full anim-pulse-dot"
                      style={{ backgroundColor: "var(--sage)" }}
                    />
                    Welcome Center · NIFES Study Hub
                  </div>
                  <h2 className="font-serif-editorial text-2xl md:text-3xl font-semibold">
                    Welcome, {displayFirstName}.
                  </h2>
                  <p className="text-sm mt-1.5 leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                    Welcome to NIFES Study Hub. 100 Level First Semester PDFs and CBT mocks are live now — pick your
                    level below to personalize your workspace, or skip for now and explore straight away.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSkipOnboarding()}
                  disabled={savingOnboarding}
                  className="p-1.5 rounded-xs cursor-pointer shrink-0 opacity-70 hover:opacity-100"
                  style={{ color: "var(--ink-muted)" }}
                  aria-label="Skip welcome screen"
                  title="Skip for now"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-left">
                <div className="surface-inset p-3">
                  <div className="font-mono-code text-[10px] font-bold" style={{ color: "var(--sage)" }}>
                    01 / ARCHIVE
                  </div>
                  <div className="text-xs font-semibold mt-0.5">Past Questions</div>
                </div>
                <div className="surface-inset p-3">
                  <div className="font-mono-code text-[10px] font-bold" style={{ color: "var(--amber)" }}>
                    02 / SIMULATOR
                  </div>
                  <div className="text-xs font-semibold mt-0.5">Timed CBT Tests</div>
                </div>
                <div className="surface-inset p-3">
                  <div className="font-mono-code text-[10px] font-bold" style={{ color: "var(--sage)" }}>
                    03 / TOOLKIT
                  </div>
                  <div className="text-xs font-semibold mt-0.5">CGPA &amp; Focus</div>
                </div>
              </div>

              <form onSubmit={handleCompleteOnboarding} className="space-y-4">
                <div>
                  <label className="field-label">Select Your Academic Level</label>
                  <div className="grid grid-cols-5 gap-2 mt-1">
                    {LEVELS.map((l) => {
                      const selected = onboardingLevel === l;
                      return (
                        <button
                          key={l}
                          type="button"
                          onClick={() => setOnboardingLevel(l)}
                          className="py-2 rounded-xs font-mono-code text-xs font-semibold cursor-pointer transition-colors"
                          style={{
                            backgroundColor: selected ? "var(--ink)" : "var(--paper)",
                            color: selected ? "var(--paper-bright)" : "var(--ink-soft)",
                            border: "1px solid var(--paper-ruled)",
                          }}
                        >
                          {l}L
                        </button>
                      );
                    })}
                  </div>
                  {!isAdmin && (
                    <div className="text-[11px] mt-1" style={{ color: "var(--ink-muted)" }}>
                      Note: Switching to another level later requires Admin approval.
                    </div>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="field-label" htmlFor="welcomeDept">
                      Department / Program
                    </label>
                    <input
                      id="welcomeDept"
                      type="text"
                      placeholder="e.g. Mechanical Engineering"
                      className="field-input text-sm"
                      value={onboardingDepartment}
                      onChange={(e) => setOnboardingDepartment(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="welcomeUsername">
                      Username <span style={{ color: "var(--ink-muted)" }}>(Optional)</span>
                    </label>
                    <input
                      id="welcomeUsername"
                      type="text"
                      placeholder="e.g. scholar_ayo"
                      className="field-input font-mono-code text-sm"
                      value={onboardingUsername}
                      onChange={(e) =>
                        setOnboardingUsername(
                          e.target.value.replace(/^@+/, "").replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_.-]/g, "")
                        )
                      }
                    />
                    <div className="text-[11px] mt-1" style={{ color: "var(--ink-muted)" }}>
                      3–24 letters, numbers, _, ., or - (leave blank to skip).
                    </div>
                  </div>
                </div>

                <div>
                  <label className="field-label" htmlFor="welcomePassword">
                    Set Login Password <span style={{ color: "var(--ink-muted)" }}>(Optional · min 8 chars)</span>
                  </label>
                  <input
                    id="welcomePassword"
                    name="new-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    className="field-input text-sm"
                    value={onboardingPassword}
                    onChange={(e) => setOnboardingPassword(e.target.value)}
                  />
                  <div className="text-[11px] mt-1" style={{ color: "var(--ink-muted)" }}>
                    Minimum 8 characters — lets you sign in directly with your username or email anytime.
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="submit"
                    disabled={savingOnboarding}
                    className="btn-ink flex-1 justify-center py-2.5"
                  >
                    {savingOnboarding ? "Preparing Workspace…" : `Enter My ${onboardingLevel}L Study Hub`}
                  </button>
                  <button
                    type="button"
                    disabled={savingOnboarding}
                    onClick={() => void handleSkipOnboarding()}
                    className="btn-outline justify-center py-2.5 sm:px-5"
                  >
                    Skip for now
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </ProfileContext.Provider>
  );
}
