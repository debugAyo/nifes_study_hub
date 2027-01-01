"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Shield,
  Check,
  X,
  Download,
  Send,
  Copy,
  RefreshCw,
  Mail,
  Trash2,
  Users,
  ClipboardCheck,
  UserCheck,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";

const WHATSAPP_LAUNCH_BROADCAST = [
  "*NIFES STUDY HUB IS NOW OPEN*",
  "",
  "Past questions, timed CBT practice and course notes for every level are now available.",
  "",
  "Sign up here:",
  "https://studyhub.nifesfutminna.com.ng/sign-up",
  "",
  "- Use the same email you pre-registered with",
  "- Free for all FUTMinna students",
  "- Works on your phone",
  "",
  "Please share with your coursemates.",
  "NIFES FUTMinna Academic Team",
].join("\n");

const LEVELS = ["100", "200", "300", "400", "500"];

interface PendingQuestion {
  id: number;
  level: string;
  course: string;
  code: string;
  year?: string;
  topic?: string;
  type?: string;
  question: string;
  answer?: string;
}

interface PendingMaterial {
  id: number;
  level: string;
  course: string;
  title: string;
  type: string;
  fileUrl: string;
}

interface PendingLevelReq {
  id: number;
  fullName: string;
  currentLevel: string;
  requestedLevel: string;
  reason: string;
}

interface UserRow {
  clerkId: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  department?: string | null;
  level: string;
  levelLocked?: boolean;
  role: "user" | "admin" | "superuser";
  createdAt?: string;
  cbtCount?: number;
  cbtAvgPct?: number | null;
  openedCount?: number;
  lastActiveDate?: string | null;
}

interface WaitlistRow {
  id: number;
  fullName: string;
  email: string;
  level: string;
  department: string;
  whatsappPhone: string;
  emailVerified: boolean;
  welcomeEmailSent: boolean;
  launchEmailSent: boolean;
  hasSignedIn?: boolean;
  signedInAt?: string | null;
  createdAt: string;
}

export default function AdminPage() {
  const {
    profile,
    loading: profileLoading,
    profileError,
    isAdmin,
    isSuperuser,
    refreshProfile,
  } = useScholarProfile();
  const { showToast } = useToast();

  const isPrelaunch =
    (process.env.NEXT_PUBLIC_PRELAUNCH_MODE ?? "true").toLowerCase() !== "false";

  const [tab, setTab] = useState<"waitlist" | "users" | "moderation">(
    isPrelaunch ? "waitlist" : "moderation"
  );

  // Data state
  const [pQuestions, setPQuestions] = useState<PendingQuestion[]>([]);
  const [pMaterials, setPMaterials] = useState<PendingMaterial[]>([]);
  const [pLevelReqs, setPLevelReqs] = useState<PendingLevelReq[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistRow[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Pre-registrations filters & interactive row actions
  const [waitlistQuery, setWaitlistQuery] = useState("");
  const [waitlistLevel, setWaitlistLevel] = useState("all");
  const [waitlistStatus, setWaitlistStatus] = useState<
    "all" | "verified" | "pending" | "launched" | "signed_in" | "not_signed_in"
  >("all");
  const [resendingId, setResendingId] = useState<number | null>(null);
  const [resendingAllUnverified, setResendingAllUnverified] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Launch broadcast state
  const [confirmingBlast, setConfirmingBlast] = useState(false);
  const [sendingBlast, setSendingBlast] = useState(false);
  const [sendingTestBlast, setSendingTestBlast] = useState(false);

  // Users tab filters & updating state
  const [userQuery, setUserQuery] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState<
    "all" | "superuser" | "admin" | "user"
  >("all");
  const [userLevelFilter, setUserLevelFilter] = useState("all");
  const [updatingUserKey, setUpdatingUserKey] = useState<string | null>(null);

  // Moderation tab filters & expandable question inspect
  const [modFilter, setModFilter] = useState<
    "all" | "levels" | "questions" | "materials"
  >("all");
  const [expandedQuestionIds, setExpandedQuestionIds] = useState<Record<number, boolean>>(
    {}
  );

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoadingData(true);

    try {
      const [modRes, usrRes, waitRes] = await Promise.all([
        fetch("/api/admin/moderation", { cache: "no-store" }),
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch("/api/waitlist", { cache: "no-store" }),
      ]);
      if (modRes.ok) {
        const m = await modRes.json();
        setPQuestions(m.pendingQuestions || []);
        setPMaterials(m.pendingMaterials || []);
        setPLevelReqs(m.pendingLevelRequests || []);
      }
      if (usrRes.ok) {
        const u = await usrRes.json();
        setUsers(u.data || []);
      }
      if (waitRes.ok) {
        const w = await waitRes.json();
        setWaitlist(w.data || []);
      }
    } finally {
      setLoadingData(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) {
      void loadData(false);
    }
  }, [isAdmin, loadData]);

  // Computed metrics
  const verifiedCount = useMemo(
    () => waitlist.filter((w) => w.emailVerified).length,
    [waitlist]
  );
  const unverifiedCount = waitlist.length - verifiedCount;
  const pendingLaunchCount = useMemo(
    () => waitlist.filter((w) => w.emailVerified && !w.launchEmailSent).length,
    [waitlist]
  );
  const sentLaunchCount = useMemo(
    () => waitlist.filter((w) => w.launchEmailSent).length,
    [waitlist]
  );
  const signedInFromWaitlistCount = useMemo(
    () => waitlist.filter((w) => w.hasSignedIn).length,
    [waitlist]
  );
  const notSignedInCount = waitlist.length - signedInFromWaitlistCount;
  const totalPendingMod = pQuestions.length + pMaterials.length + pLevelReqs.length;
  const adminUsersCount = useMemo(
    () => users.filter((u) => u.role === "admin" || u.role === "superuser").length,
    [users]
  );

  const filteredWaitlist = useMemo(() => {
    const q = waitlistQuery.trim().toLowerCase();
    return waitlist.filter((w) => {
      if (waitlistLevel !== "all" && w.level !== waitlistLevel) return false;
      if (waitlistStatus === "verified" && !w.emailVerified) return false;
      if (waitlistStatus === "pending" && w.emailVerified) return false;
      if (waitlistStatus === "launched" && !w.launchEmailSent) return false;
      if (waitlistStatus === "signed_in" && !w.hasSignedIn) return false;
      if (waitlistStatus === "not_signed_in" && w.hasSignedIn) return false;
      if (waitlistStatus === "launched" && !w.launchEmailSent) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.email.toLowerCase().includes(q) ||
        w.department.toLowerCase().includes(q)
      );
    });
  }, [waitlist, waitlistQuery, waitlistLevel, waitlistStatus]);

  const filteredUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
      if (userLevelFilter !== "all" && String(u.level) !== userLevelFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.department || "").toLowerCase().includes(q)
      );
    });
  }, [users, userQuery, userRoleFilter, userLevelFilter]);

  // Handlers
  const handleModerate = async (
    entity: "questions" | "materials" | "level_requests",
    id: number,
    decision: "approved" | "rejected"
  ) => {
    const res = await fetch("/api/admin/moderation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity, id, decision }),
    });
    if (res.ok) {
      showToast("success", `Submission ${decision}.`);
      void loadData(true);
    } else {
      showToast("error", "Moderation update failed.");
    }
  };

  const handleUserUpdate = async (
    clerkId: string,
    payload: { role?: string; level?: string }
  ) => {
    setUpdatingUserKey(`${clerkId}:${payload.role ? "role" : "level"}`);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clerkId, ...payload }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(
          "success",
          payload.role
            ? `Role updated to ${payload.role}.`
            : `Academic level updated to ${payload.level}L.`
        );
        void loadData(true);
      } else {
        showToast("error", j.error || "Could not update scholar account.");
      }
    } finally {
      setUpdatingUserKey(null);
    }
  };

  const handleResendWaitlistEmail = async (row: WaitlistRow) => {
    setResendingId(row.id);
    try {
      const res = await fetch("/api/waitlist", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id, action: "resend_email" }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast(
          "success",
          j.kind === "welcome"
            ? `Welcome email re-sent to ${row.email}.`
            : `Confirmation link re-sent to ${row.email}.`
        );
        void loadData(true);
      } else {
        showToast("error", j.error || "Could not resend email.");
      }
    } finally {
      setResendingId(null);
    }
  };

  const handleDeleteWaitlistRow = async (id: number) => {
    setDeletingId(id);
    try {
      const res = await fetch(`/api/waitlist?id=${id}`, { method: "DELETE" });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast("success", "Registration entry removed.");
        setConfirmDeleteId(null);
        setWaitlist((prev) => prev.filter((item) => item.id !== id));
      } else {
        showToast("error", j.error || "Failed to remove entry.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast("success", `${label} copied to clipboard.`);
    } catch {
      showToast("error", "Could not access clipboard.");
    }
  };

  const handleSendTestLaunch = async () => {
    setSendingTestBlast(true);
    try {
      const res = await fetch("/api/admin/launch-blast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testOnly: true }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        showToast("success", `Test launch email sent to ${j.recipient || "your email"}.`);
      } else {
        showToast("error", j.error || "Could not send test launch email.");
      }
    } finally {
      setSendingTestBlast(false);
    }
  };

  const handleSendLaunchBlast = async () => {
    setSendingBlast(true);
    try {
      const res = await fetch("/api/admin/launch-blast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testOnly: false }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        const msg =
          j.sent > 0
            ? `Sent launch email to ${j.sent} verified registrant(s).${
                j.remaining > 0 ? ` ${j.remaining} remaining for next batch.` : ""
              }`
            : j.message || "No pending verified registrants.";
        showToast("success", msg);
        setConfirmingBlast(false);
        void loadData(true);
      } else {
        showToast("error", j.error || "Launch announcement send failed.");
      }
    } finally {
      setSendingBlast(false);
    }
  };

  const handleExportWaitlistCsv = () => {
    const headers = [
      "Full Name",
      "Email",
      "Level",
      "Department",
      "WhatsApp",
      "Verified",
      "Launch Email",
      "Registered At",
    ];
    const escapeCell = (val: string) => `"${val.replaceAll('"', '""')}"`;
    const rows = filteredWaitlist.map((w) =>
      [
        w.fullName,
        w.email,
        `${w.level}L`,
        w.department,
        w.whatsappPhone || "",
        w.emailVerified ? "Verified" : "Pending",
        w.launchEmailSent ? "Sent" : "Not Sent",
        new Date(w.createdAt).toISOString(),
      ]
        .map((c) => escapeCell(String(c)))
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nifes-studyhub-preregistrations.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  // Never flash "Admin Privileges Required" while profile is still loading!
  if (profileLoading && !profile) {
    return (
      <div className="space-y-6">
        <div className="surface-card p-6 animate-pulse h-24" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="surface-card p-5 animate-pulse h-24" />
          ))}
        </div>
        <div className="surface-card p-8 animate-pulse h-64" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="surface-card p-10 text-center max-w-md mx-auto mt-10 space-y-3">
        <Shield className="w-8 h-8 mx-auto" style={{ color: "var(--red)" }} />
        <h1 className="font-serif-editorial text-2xl font-semibold">
          Admin Privileges Required
        </h1>
        <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
          {profileError
            ? `Profile sync error: ${profileError}`
            : "This panel is restricted to NIFES Academic Admins and Executive Superusers."}
        </p>
        <button
          type="button"
          onClick={() => void refreshProfile(true)}
          className="btn-outline text-xs mx-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Retry Profile Sync
        </button>
      </div>
    );
  }

  const pillClass = (active: boolean) => ({
    className:
      "px-3 py-1 rounded-xs font-mono-code text-xs cursor-pointer transition-colors",
    style: {
      backgroundColor: active ? "var(--ink)" : "var(--paper)",
      color: active ? "var(--paper-bright)" : "var(--ink-soft)",
      border: "1px solid var(--paper-ruled)",
    },
  });

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs font-semibold"
              style={{
                backgroundColor: "var(--amber-light)",
                color: "var(--amber)",
              }}
            >
              {isSuperuser ? "Executive Superuser" : "Academic Admin"}
            </span>
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs"
              style={{
                backgroundColor: isPrelaunch ? "var(--sage-light)" : "var(--paper-darker)",
                color: isPrelaunch ? "var(--sage)" : "var(--ink-soft)",
              }}
            >
              {isPrelaunch ? "Pre-Launch Mode" : "Public Live Mode"}
            </span>
          </div>
          <h1 className="font-serif-editorial text-3xl font-semibold">Admin Command Center</h1>
          <p className="text-sm mt-0.5" style={{ color: "var(--ink-muted)" }}>
            Manage student pre-registrations, launch broadcasts, portal accounts, and academic submissions.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing || loadingData}
          onClick={() => void loadData(true)}
          className="btn-outline text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing…" : "Refresh Data"}
        </button>
      </div>

      {/* 4 Interactive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setTab("waitlist");
            setWaitlistStatus("all");
          }}
          className="surface-card hover-lift p-4 text-left cursor-pointer space-y-2"
          style={{
            borderColor: tab === "waitlist" ? "var(--sage)" : "var(--paper-ruled)",
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Pre-Registrations
            </span>
            <Mail className="w-4 h-4" style={{ color: "var(--sage)" }} />
          </div>
          <div className="font-serif-editorial text-3xl font-semibold tabular-nums">
            {waitlist.length}
          </div>
          <div className="space-y-1">
            <div
              className="h-1.5 rounded-xs overflow-hidden"
              style={{ backgroundColor: "var(--paper-darker)" }}
            >
              <div
                className="h-full transition-all"
                style={{
                  width: `${waitlist.length ? (verifiedCount / waitlist.length) * 100 : 0}%`,
                  backgroundColor: "var(--sage)",
                }}
              />
            </div>
            <div className="font-mono-code text-[11px]" style={{ color: "var(--ink-muted)" }}>
              {verifiedCount} verified · {unverifiedCount} pending
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("waitlist");
            setWaitlistStatus("verified");
          }}
          className="surface-card hover-lift p-4 text-left cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Launch Queue
            </span>
            <UserCheck className="w-4 h-4" style={{ color: "var(--sage)" }} />
          </div>
          <div
            className="font-serif-editorial text-3xl font-semibold tabular-nums"
            style={{ color: "var(--sage)" }}
          >
            {pendingLaunchCount}
          </div>
          <div className="font-mono-code text-[11px]" style={{ color: "var(--ink-muted)" }}>
            Verified ready · {sentLaunchCount} already emailed
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("users");
            setUserRoleFilter("all");
          }}
          className="surface-card hover-lift p-4 text-left cursor-pointer space-y-2"
          style={{
            borderColor: tab === "users" ? "var(--sage)" : "var(--paper-ruled)",
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Portal Users
            </span>
            <Users className="w-4 h-4" style={{ color: "var(--amber)" }} />
          </div>
          <div className="font-serif-editorial text-3xl font-semibold tabular-nums">
            {users.length}
          </div>
          <div className="font-mono-code text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {adminUsersCount} admin/superuser account(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab("moderation");
            setModFilter("all");
          }}
          className="surface-card hover-lift p-4 text-left cursor-pointer space-y-2"
          style={{
            borderColor: tab === "moderation" ? "var(--sage)" : "var(--paper-ruled)",
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Pending Review
            </span>
            <ClipboardCheck className="w-4 h-4" style={{ color: "var(--amber)" }} />
          </div>
          <div className="font-serif-editorial text-3xl font-semibold tabular-nums">
            {totalPendingMod}
          </div>
          <div className="font-mono-code text-[11px]" style={{ color: "var(--ink-muted)" }}>
            {pQuestions.length} Qs · {pMaterials.length} files · {pLevelReqs.length} upgrades
          </div>
        </button>
      </div>

      {/* Primary Section Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("waitlist")}
          className={tab === "waitlist" ? "btn-ink" : "btn-outline"}
        >
          Pre-Registrations ({waitlist.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("users")}
          className={tab === "users" ? "btn-ink" : "btn-outline"}
        >
          Portal Users ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("moderation")}
          className={tab === "moderation" ? "btn-ink" : "btn-outline"}
        >
          Pending Review ({totalPendingMod})
        </button>
      </div>

      {loadingData ? (
        <div className="surface-card p-8 animate-pulse h-48" />
      ) : tab === "waitlist" ? (
        <div className="surface-card p-5 space-y-4">
          {isSuperuser && (
            <div className="surface-inset p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div
                    className="font-mono-code text-[11px] uppercase tracking-wider"
                    style={{ color: "var(--sage)" }}
                  >
                    Official Launch Broadcast
                  </div>
                  <p className="text-xs mt-0.5" style={{ color: "var(--ink-soft)" }}>
                    {pendingLaunchCount} verified registrant(s) queued · {sentLaunchCount} already
                    notified (max 100 per batch).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(WHATSAPP_LAUNCH_BROADCAST, "WhatsApp launch message")
                    }
                    className="btn-outline text-xs"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy WhatsApp Text
                  </button>
                  <button
                    type="button"
                    disabled={sendingTestBlast}
                    onClick={handleSendTestLaunch}
                    className="btn-outline text-xs"
                  >
                    {sendingTestBlast ? "Sending Test…" : "Send Test to Me"}
                  </button>
                  <button
                    type="button"
                    disabled={pendingLaunchCount === 0 || sendingBlast}
                    onClick={() => setConfirmingBlast(true)}
                    className="btn-ink text-xs"
                  >
                    <Send className="w-3.5 h-3.5" /> Send Launch Announcement
                  </button>
                </div>
              </div>

              {confirmingBlast && (
                <div
                  className="p-3.5 rounded-xs flex flex-wrap items-center justify-between gap-3 text-xs"
                  style={{
                    backgroundColor: "var(--paper-bright)",
                    border: "1px solid var(--paper-ruled)",
                  }}
                >
                  <span style={{ color: "var(--ink-soft)" }}>
                    Send the official launch email to{" "}
                    <strong>{Math.min(100, pendingLaunchCount)}</strong> verified registrant(s)
                    now? Ensure <code>NEXT_PUBLIC_PRELAUNCH_MODE=false</code> is live first.
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={sendingBlast}
                      onClick={handleSendLaunchBlast}
                      className="btn-sage text-xs py-1.5"
                    >
                      {sendingBlast ? "Sending…" : "Confirm & Send"}
                    </button>
                    <button
                      type="button"
                      disabled={sendingBlast}
                      onClick={() => setConfirmingBlast(false)}
                      className="btn-outline text-xs py-1.5"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Filter Pills + Search + CSV */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWaitlistStatus("all")}
                {...pillClass(waitlistStatus === "all")}
              >
                All ({waitlist.length})
              </button>
              <button
                type="button"
                onClick={() => setWaitlistStatus("verified")}
                {...pillClass(waitlistStatus === "verified")}
              >
                Verified ({verifiedCount})
              </button>
              <button
                type="button"
                onClick={() => setWaitlistStatus("pending")}
                {...pillClass(waitlistStatus === "pending")}
              >
                Pending Email ({unverifiedCount})
              </button>
              <button
                type="button"
                onClick={() => setWaitlistStatus("launched")}
                {...pillClass(waitlistStatus === "launched")}
              >
                Launch Sent ({sentLaunchCount})
              </button>
              <button
                type="button"
                onClick={() => setWaitlistStatus("signed_in")}
                {...pillClass(waitlistStatus === "signed_in")}
              >
                Signed In ({signedInFromWaitlistCount})
              </button>
              <button
                type="button"
                onClick={() => setWaitlistStatus("not_signed_in")}
                {...pillClass(waitlistStatus === "not_signed_in")}
              >
                Not Signed In ({notSignedInCount})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {unverifiedCount > 0 && (
                <button
                  type="button"
                  disabled={resendingAllUnverified}
                  onClick={async () => {
                    setResendingAllUnverified(true);
                    try {
                      const res = await fetch("/api/waitlist", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "resend_all_unverified" }),
                      });
                      const j = await res.json().catch(() => ({}));
                      if (res.ok) {
                        showToast(
                          "success",
                          `Sent confirmation reminders to ${j.sentCount ?? 0} unverified scholar${j.sentCount === 1 ? "" : "s"}.`
                        );
                      } else {
                        showToast("error", j.error || "Could not resend confirmation emails.");
                      }
                    } finally {
                      setResendingAllUnverified(false);
                    }
                  }}
                  className="btn-sage text-xs"
                >
                  {resendingAllUnverified
                    ? "Sending reminders…"
                    : `Resend to All Unverified (${unverifiedCount})`}
                </button>
              )}

              <button
                type="button"
                onClick={handleExportWaitlistCsv}
                className="btn-outline text-xs"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV ({filteredWaitlist.length})
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              className="field-input max-w-xs py-1.5 text-sm"
              placeholder="Search name, email, department…"
              value={waitlistQuery}
              onChange={(e) => setWaitlistQuery(e.target.value)}
            />
            <select
              className="field-input w-36 py-1.5 text-sm"
              value={waitlistLevel}
              onChange={(e) => setWaitlistLevel(e.target.value)}
            >
              <option value="all">All Levels</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l} Level
                </option>
              ))}
            </select>
          </div>

          {filteredWaitlist.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: "var(--ink-muted)" }}>
              No pre-registrations match your current filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr
                    style={{
                      borderBottom: "1px solid var(--paper-ruled)",
                      color: "var(--ink-muted)",
                    }}
                    className="font-mono-code text-xs uppercase"
                  >
                    <th className="py-2.5 pr-4">Scholar</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Level &amp; Dept</th>
                    <th className="py-2.5 pr-4">WhatsApp</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Registered</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWaitlist.map((w) => (
                    <tr
                      key={w.id}
                      style={{ borderBottom: "1px solid var(--paper-ruled)" }}
                    >
                      <td className="py-3 pr-4 font-medium">{w.fullName}</td>
                      <td className="py-3 pr-4 font-mono-code text-xs">
                        <div className="flex items-center gap-1.5">
                          <span>{w.email}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(w.email, "Email")}
                            className="p-1 rounded-xs cursor-pointer opacity-70 hover:opacity-100"
                            title="Copy email"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <span className="font-mono-code font-semibold">{w.level}L</span> ·{" "}
                        {w.department}
                      </td>
                      <td className="py-3 pr-4 font-mono-code text-xs">
                        {w.whatsappPhone || "—"}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className="font-mono-code text-[11px] px-2 py-0.5 rounded-xs"
                            style={{
                              backgroundColor: w.emailVerified
                                ? "var(--sage-light)"
                                : "var(--amber-light)",
                              color: w.emailVerified ? "var(--sage)" : "var(--amber)",
                            }}
                          >
                            {w.emailVerified ? "Verified" : "Pending"}
                          </span>
                          {w.launchEmailSent && (
                            <span
                              className="font-mono-code text-[10px] px-1.5 py-0.5 rounded-xs"
                              style={{
                                backgroundColor: "var(--paper-darker)",
                                color: "var(--ink-soft)",
                              }}
                            >
                              Launched
                            </span>
                          )}
                          <span
                            className="font-mono-code text-[10px] font-semibold px-1.5 py-0.5 rounded-xs"
                            style={{
                              backgroundColor: w.hasSignedIn
                                ? "var(--sage-light)"
                                : "var(--paper-darker)",
                              color: w.hasSignedIn ? "var(--sage)" : "var(--ink-muted)",
                            }}
                          >
                            {w.hasSignedIn ? "Account Active" : "Not Signed In"}
                          </span>
                        </div>
                      </td>
                      <td
                        className="py-3 pr-4 font-mono-code text-xs"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {new Date(w.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 text-right">
                        {confirmDeleteId === w.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === w.id}
                              onClick={() => void handleDeleteWaitlistRow(w.id)}
                              className="btn-outline text-[11px] py-1 px-2"
                              style={{ color: "var(--red)", borderColor: "var(--red)" }}
                            >
                              {deletingId === w.id ? "Removing…" : "Confirm"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="btn-outline text-[11px] py-1 px-2"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={resendingId === w.id}
                              onClick={() => void handleResendWaitlistEmail(w)}
                              className="btn-outline text-[11px] py-1 px-2"
                              title={
                                w.emailVerified
                                  ? "Resend Welcome & WhatsApp email"
                                  : "Resend Confirmation link"
                              }
                            >
                              <Mail className="w-3 h-3" />
                              {resendingId === w.id
                                ? "Sending…"
                                : w.emailVerified
                                ? "Resend Welcome"
                                : "Resend Confirm"}
                            </button>
                            {isSuperuser && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(w.id)}
                                className="btn-outline text-[11px] py-1 px-2"
                                style={{ color: "var(--red)" }}
                                title="Remove duplicate or typo entry"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : tab === "users" ? (
        <div className="surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "superuser", "admin", "user"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setUserRoleFilter(r)}
                  {...pillClass(userRoleFilter === r)}
                >
                  {r === "all"
                    ? `All (${users.length})`
                    : r === "superuser"
                    ? "Superusers"
                    : r === "admin"
                    ? "Admins"
                    : "Scholars"}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                className="field-input max-w-xs py-1.5 text-sm"
                placeholder="Search scholar name or email…"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
              />
              <select
                className="field-input w-36 py-1.5 text-sm"
                value={userLevelFilter}
                onChange={(e) => setUserLevelFilter(e.target.value)}
              >
                <option value="all">All Levels</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l} Level
                  </option>
                ))}
              </select>
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: "var(--ink-muted)" }}>
              No portal users match your filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr
                    style={{
                      borderBottom: "1px solid var(--paper-ruled)",
                      color: "var(--ink-muted)",
                    }}
                    className="font-mono-code text-xs uppercase"
                  >
                    <th className="py-2.5 pr-4">Scholar</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Activity</th>
                    <th className="py-2.5 pr-4">Academic Level</th>
                    <th className="py-2.5">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => {
                    const initial = (u.fullName || "S").charAt(0).toUpperCase();
                    return (
                      <tr
                        key={u.clerkId}
                        style={{ borderBottom: "1px solid var(--paper-ruled)" }}
                      >
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-8 h-8 rounded-full overflow-hidden inline-flex items-center justify-center font-serif-editorial text-xs font-semibold shrink-0"
                              style={{
                                backgroundColor: "var(--sage-light)",
                                color: "var(--sage)",
                                border: "1px solid var(--paper-ruled)",
                              }}
                            >
                              {u.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={u.avatarUrl}
                                  alt={u.fullName}
                                  className="w-full h-full object-cover"
                                  referrerPolicy="no-referrer"
                                />
                              ) : (
                                initial
                              )}
                            </span>
                            <div>
                              <div className="font-medium leading-tight">
                                {u.fullName}
                                {u.clerkId === profile?.clerkId && (
                                  <span
                                    className="ml-1.5 font-mono-code text-[10px] px-1.5 py-0.5 rounded-xs"
                                    style={{
                                      backgroundColor: "var(--paper-darker)",
                                      color: "var(--ink-muted)",
                                    }}
                                  >
                                    You
                                  </span>
                                )}
                              </div>
                              {u.department && (
                                <div
                                  className="text-xs mt-0.5"
                                  style={{ color: "var(--ink-muted)" }}
                                >
                                  {u.department}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-mono-code text-xs">
                          <div className="flex items-center gap-1.5">
                            <span>{u.email}</span>
                            <button
                              type="button"
                              onClick={() => void handleCopyText(u.email, "Email")}
                              className="p-1 rounded-xs cursor-pointer opacity-70 hover:opacity-100"
                              title="Copy email"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <div className="font-mono-code font-semibold" style={{ color: (u.cbtCount || 0) > 0 || (u.openedCount || 0) > 0 ? "var(--sage)" : "var(--ink-muted)" }}>
                            {(u.cbtCount || 0) > 0
                              ? `${u.cbtCount} CBT (${u.cbtAvgPct ?? 0}%)`
                              : (u.openedCount || 0) > 0
                              ? `${u.openedCount} opened`
                              : "Signed in"}
                          </div>
                          <div className="font-mono-code text-[10px] mt-0.5" style={{ color: "var(--ink-muted)" }}>
                            {u.lastActiveDate
                              ? `Active ${u.lastActiveDate}`
                              : u.createdAt
                              ? `Joined ${new Date(u.createdAt).toLocaleDateString()}`
                              : "—"}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <select
                            className="field-input w-28 py-1 text-xs font-mono-code"
                            disabled={updatingUserKey === `${u.clerkId}:level`}
                            value={u.level || "100"}
                            onChange={(e) =>
                              void handleUserUpdate(u.clerkId, { level: e.target.value })
                            }
                          >
                            {LEVELS.map((l) => (
                              <option key={l} value={l}>
                                {l}L
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3">
                          {isSuperuser && u.clerkId !== profile?.clerkId ? (
                            <select
                              className="field-input w-36 py-1 text-xs font-mono-code"
                              disabled={updatingUserKey === `${u.clerkId}:role`}
                              value={u.role}
                              onChange={(e) =>
                                void handleUserUpdate(u.clerkId, { role: e.target.value })
                              }
                            >
                              <option value="user">user</option>
                              <option value="admin">admin</option>
                              <option value="superuser">superuser</option>
                            </select>
                          ) : (
                            <span
                              className="font-mono-code text-xs px-2 py-0.5 rounded-xs font-semibold"
                              style={{
                                backgroundColor:
                                  u.role === "superuser" || u.role === "admin"
                                    ? "var(--amber-light)"
                                    : "var(--sage-light)",
                                color:
                                  u.role === "superuser" || u.role === "admin"
                                    ? "var(--amber)"
                                    : "var(--sage)",
                              }}
                            >
                              {u.role}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Sub-filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModFilter("all")}
              {...pillClass(modFilter === "all")}
            >
              All Pending ({totalPendingMod})
            </button>
            <button
              type="button"
              onClick={() => setModFilter("levels")}
              {...pillClass(modFilter === "levels")}
            >
              Level Upgrades ({pLevelReqs.length})
            </button>
            <button
              type="button"
              onClick={() => setModFilter("questions")}
              {...pillClass(modFilter === "questions")}
            >
              Past Questions ({pQuestions.length})
            </button>
            <button
              type="button"
              onClick={() => setModFilter("materials")}
              {...pillClass(modFilter === "materials")}
            >
              Course Materials ({pMaterials.length})
            </button>
          </div>

          {(modFilter === "all" || modFilter === "levels") && (
            <section className="surface-card p-5 space-y-3">
              <h2 className="font-serif-editorial text-lg font-semibold">
                Pending Level Upgrade Requests ({pLevelReqs.length})
              </h2>
              {pLevelReqs.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                  No pending level upgrade requests.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pLevelReqs.map((r) => (
                    <div
                      key={r.id}
                      className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-sm">
                          {r.fullName} ·{" "}
                          <span className="font-mono-code">
                            {r.currentLevel}L → {r.requestedLevel}L
                          </span>
                        </div>
                        <div className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                          {r.reason || "Academic progression"}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleModerate("level_requests", r.id, "approved")}
                          className="btn-sage text-xs py-1.5"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModerate("level_requests", r.id, "rejected")}
                          className="btn-outline text-xs py-1.5"
                          style={{ color: "var(--red)" }}
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {(modFilter === "all" || modFilter === "questions") && (
            <section className="surface-card p-5 space-y-3">
              <h2 className="font-serif-editorial text-lg font-semibold">
                Pending Past Questions ({pQuestions.length})
              </h2>
              {pQuestions.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                  No pending questions.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pQuestions.map((q) => {
                    const expanded = Boolean(expandedQuestionIds[q.id]);
                    return (
                      <div key={q.id} className="surface-inset p-3.5 space-y-2.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="font-mono-code text-xs font-semibold">
                              {q.level}L · {q.course} {q.code ? `(${q.code})` : ""}
                              {q.year ? ` · ${q.year}` : ""}
                              {q.type ? ` · ${q.type}` : ""}
                            </div>
                            <div className="text-sm mt-1">{q.question}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            {q.answer && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedQuestionIds((prev) => ({
                                    ...prev,
                                    [q.id]: !prev[q.id],
                                  }))
                                }
                                className="btn-outline text-xs py-1.5"
                              >
                                {expanded ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" /> Hide Answer
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" /> View Answer
                                  </>
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleModerate("questions", q.id, "approved")}
                              className="btn-sage text-xs py-1.5"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleModerate("questions", q.id, "rejected")}
                              className="btn-outline text-xs py-1.5"
                              style={{ color: "var(--red)" }}
                            >
                              Reject
                            </button>
                          </div>
                        </div>

                        {expanded && q.answer && (
                          <div
                            className="p-3 rounded-xs text-xs leading-relaxed whitespace-pre-wrap"
                            style={{
                              backgroundColor: "var(--paper-bright)",
                              border: "1px solid var(--paper-ruled)",
                              color: "var(--ink-soft)",
                            }}
                          >
                            <div
                              className="font-mono-code text-[10px] uppercase tracking-wider mb-1"
                              style={{ color: "var(--sage)" }}
                            >
                              Submitted Solution / Answer
                            </div>
                            {q.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {(modFilter === "all" || modFilter === "materials") && (
            <section className="surface-card p-5 space-y-3">
              <h2 className="font-serif-editorial text-lg font-semibold">
                Pending Course Materials ({pMaterials.length})
              </h2>
              {pMaterials.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                  No pending materials.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {pMaterials.map((m) => (
                    <div
                      key={m.id}
                      className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-semibold text-sm">{m.title}</div>
                        <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                          {m.level}L · {m.course} ·{" "}
                          <a
                            href={`/api/materials/${m.id}/file`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: "var(--sage)" }}
                          >
                            Preview File
                          </a>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleModerate("materials", m.id, "approved")}
                          className="btn-sage text-xs py-1.5"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleModerate("materials", m.id, "rejected")}
                          className="btn-outline text-xs py-1.5"
                          style={{ color: "var(--red)" }}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
