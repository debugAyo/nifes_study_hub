"use client";

import React, { useEffect, useState } from "react";
import { useAuth, useClerk, useUser } from "@clerk/nextjs";
import Link from "next/link";
import { Upload, ShieldAlert, KeyRound, Eye, EyeOff, CheckCircle2, FileText, ArrowRight } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { ThemeSwatchGrid } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";
import { toFriendlyError } from "@/lib/friendly-error";
import { formatBytes } from "@/lib/materials-validation";
import { sendWithXhr } from "@/lib/xhr-upload";
import { TiltCard } from "@/components/motion/TiltCard";
import { CountUp } from "@/components/motion/CountUp";

interface MyQuestion {
  id: number;
  level: string;
  course: string;
  question: string;
  status: string;
  createdAt?: string;
}

interface MyMaterial {
  id: number;
  level: string;
  course: string;
  title: string;
  type: string;
  fileSize?: number;
  status: string;
  createdAt?: string;
}

interface LevelReqItem {
  id: number;
  currentLevel: string;
  requestedLevel: string;
  reason: string;
  status: string;
}

export default function ProfilePage() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const { signOut } = useClerk();
  const { profile, loading, profileError, isAdmin, refreshProfile } = useScholarProfile();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("");
  const [level, setLevel] = useState("100");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarProgressPct, setAvatarProgressPct] = useState<number | null>(null);

  // Direct Login Credentials (Username + Password synced with Clerk & Neon)
  const [username, setUsername] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);

  const [reqLevel, setReqLevel] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const [myQuestions, setMyQuestions] = useState<MyQuestion[]>([]);
  const [myMaterials, setMyMaterials] = useState<MyMaterial[]>([]);
  const [myRequests, setMyRequests] = useState<LevelReqItem[]>([]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || "");
      setDepartment(profile.department || "");
      setLevel(profile.level || "100");
      setUsername(profile.username || "");
    }
  }, [profile]);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setMyQuestions(j.myQuestions || []);
        setMyMaterials(j.myMaterials || []);
        setMyRequests(j.myLevelRequests || []);
      })
      .catch(() => null);
  }, []);

  const avatarUrl = profile?.avatarUrl || user?.imageUrl || null;
  const initial = (fullName || user?.firstName || "S").charAt(0).toUpperCase();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, string> = { fullName, department };
      if (isAdmin) payload.level = level;
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        await refreshProfile();
        showToast("success", "Profile details saved.");
      } else {
        showToast("error", toFriendlyError(json.error, "Could not update profile right now — we are working on it."));
      }
    } catch {
      showToast("error", "Something went wrong on our end — we are working on it.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = username.trim().toLowerCase();

    if (!cleanUser && !newPassword) {
      showToast("error", "Enter a username or a new password to save.");
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      showToast("error", "New password and confirmation password do not match.");
      return;
    }

    if (newPassword && newPassword.length < 8) {
      showToast("error", "Password must be at least 8 characters long.");
      return;
    }

    setSavingCreds(true);
    try {
      const res = await fetch("/api/profile/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: cleanUser,
          newPassword: newPassword || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        // Safely offer browser / Google Password Manager auto-save where supported
        if (newPassword && typeof window !== "undefined") {
          try {
            const idForManager = cleanUser || profile?.email || "";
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
                password: newPassword,
                name: profile?.fullName || idForManager,
              });
              void navigator.credentials.store(cred).catch(() => {});
            }
            window.localStorage.setItem("nifes_last_auth_method", "password");
            if (idForManager) {
              window.localStorage.setItem("nifes_last_username", idForManager);
            }
          } catch {
            // Non-blocking: unsupported browsers ignore silently
          }
        }
        setNewPassword("");
        setConfirmPassword("");
        await refreshProfile();
        showToast(
          "success",
          json.passwordUpdated && json.usernameUpdated
            ? `Username "${cleanUser}" and password synced. You can now sign in directly without email codes.`
            : json.passwordUpdated
            ? "Password synced. You can now sign in directly without email codes."
            : `Username "${cleanUser}" saved and synced.`
        );
      } else {
        showToast(
          "error",
          toFriendlyError(json.error, "Could not sync credentials right now — we are working on it.")
        );
      }
    } catch {
      showToast("error", "Something went wrong on our end — we are working on it.");
    } finally {
      setSavingCreds(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("error", `Selected image (${formatBytes(file.size)}) exceeds the 2 MB avatar limit.`);
      e.target.value = "";
      return;
    }
    setUploadingAvatar(true);
    setAvatarProgressPct(0);
    try {
      const token = await getToken().catch(() => null);
      const fd = new FormData();
      fd.append("avatar", file);
      const res = await sendWithXhr({
        url: "/api/profile",
        method: "POST",
        body: fd,
        token,
        onUploadProgress: (loaded, total) => {
          if (total > 0) {
            setAvatarProgressPct(Math.min(98, Math.round((loaded / total) * 98)));
          }
        },
      });
      if (res.ok) {
        setAvatarProgressPct(100);
        await refreshProfile();
        showToast("success", "Profile avatar updated.");
      } else {
        showToast("error", res.errorMessage || "Avatar upload is temporarily unavailable — we are working on it.");
      }
    } catch {
      showToast("error", "Something went wrong on our end — we are working on it.");
    } finally {
      setUploadingAvatar(false);
      setAvatarProgressPct(null);
      e.target.value = "";
    }
  };

  const handleLevelRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReq(true);
    try {
      const res = await fetch("/api/level-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestedLevel: reqLevel, reason: reqReason }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setMyRequests((prev) => [json.data, ...prev]);
        setReqLevel("");
        setReqReason("");
        showToast("success", "Level upgrade request submitted for Admin approval.");
      } else {
        showToast("error", toFriendlyError(json.error, "Could not submit request right now — we are working on it."));
      }
    } catch {
      showToast("error", "Something went wrong on our end — we are working on it.");
    } finally {
      setSubmittingReq(false);
    }
  };

  const totalSentCount = myQuestions.length + myMaterials.length;
  const approvedCount =
    myQuestions.filter((q) => q.status === "approved").length +
    myMaterials.filter((m) => m.status === "approved").length;
  const pendingCount =
    myQuestions.filter((q) => q.status === "pending").length +
    myMaterials.filter((m) => m.status === "pending").length;
  const rejectedCount =
    myQuestions.filter((q) => q.status === "rejected").length +
    myMaterials.filter((m) => m.status === "rejected").length;
  const pendingReq = myRequests.find((r) => r.status === "pending");

  return (
    <div className="space-y-8 min-w-0 max-w-full">
      <div className="anim-fade-up">
        <h1 className="font-serif-editorial text-3xl font-semibold">Scholar Profile</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Academic identity, direct username &amp; password sign-in, theme preferences, and moderation ledger.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start min-w-0">
        {/* Left Column: Identity & Theme */}
        <div className="surface-card p-4 sm:p-6 space-y-6 anim-fade-up anim-delay-1 min-w-0">
          <div className="flex items-center gap-4 pb-5" style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
            <TiltCard className="avatar-ring shrink-0" maxTilt={10} spotlight={false}>
            <div
              className="w-16 h-16 rounded-full overflow-hidden flex items-center justify-center shrink-0 font-serif-editorial text-2xl font-semibold"
              style={{
                backgroundColor: "var(--sage-light)",
                color: "var(--sage)",
                border: "2px solid var(--paper-bright)",
              }}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={fullName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                initial
              )}
            </div>
            </TiltCard>
            <div>
              <label className="btn-outline text-xs py-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingAvatar
                  ? avatarProgressPct !== null
                    ? `Uploading (${avatarProgressPct}%)…`
                    : "Uploading…"
                  : "Upload"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={uploadingAvatar}
                  onChange={handleAvatarUpload}
                />
              </label>
              <div className="text-[11px] mt-1.5" style={{ color: "var(--ink-muted)" }}>
                JPG, PNG, or WebP. Max 2 MB.
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="field-label" htmlFor="pName">Full Name</label>
              <input id="pName" className="field-input" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>

            <div>
              <label className="field-label" htmlFor="pEmail">University / Fellowship Email</label>
              <input id="pEmail" className="field-input" value={profile?.email || user?.primaryEmailAddress?.emailAddress || ""} disabled />
              {profileError && (
                <div
                  className="mt-2 p-2.5 rounded-xs text-xs flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: "var(--red-light)",
                    color: "var(--red)",
                    border: "1px solid var(--red)",
                  }}
                >
                  <span>{toFriendlyError(profileError)}</span>
                  <button
                    type="button"
                    onClick={() => refreshProfile(true)}
                    className="underline font-semibold shrink-0"
                  >
                    Retry Sync
                  </button>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="field-label" htmlFor="pDept">Department / Program</label>
                <input id="pDept" className="field-input" placeholder="e.g. Mechanical Engineering" value={department} onChange={(e) => setDepartment(e.target.value)} />
              </div>
              <div>
                <label className="field-label" htmlFor="pLvl">Current Level</label>
                <select
                  id="pLvl"
                  className="field-input"
                  value={level}
                  disabled={!isAdmin}
                  onChange={(e) => setLevel(e.target.value)}
                >
                  {["100", "200", "300", "400", "500"].map((l) => (
                    <option key={l} value={l}>{l} Level</option>
                  ))}
                </select>
                <div className="text-[11px] mt-1" style={{ color: "var(--ink-muted)" }}>
                  {isAdmin ? "Admin privilege: editable." : "Locked. Request upgrade below."}
                </div>
              </div>
            </div>

            <div>
              <label className="field-label">Fellowship Role</label>
              <span
                className="font-mono-code text-xs font-semibold px-2.5 py-1 rounded-xs inline-block"
                style={{
                  backgroundColor: profileError
                    ? "var(--red-light)"
                    : isAdmin
                    ? "var(--amber-light)"
                    : "var(--sage-light)",
                  color: profileError
                    ? "var(--red)"
                    : isAdmin
                    ? "var(--amber)"
                    : "var(--sage)",
                }}
              >
                {loading && !profile
                  ? "Syncing role…"
                  : profileError
                  ? "Sync Pending"
                  : !profile
                  ? "Role Unavailable"
                  : profile.role === "superuser"
                  ? "Executive Superuser"
                  : profile.role === "admin"
                  ? "Academic Admin"
                  : "Student Scholar"}
              </span>
            </div>

            <div>
              <label className="field-label">Appearance &amp; Study Theme</label>
              <ThemeSwatchGrid />
            </div>

            <button type="submit" disabled={saving} className="btn-ink w-full">
              {saving ? "Saving…" : "Save Profile Changes"}
            </button>
          </form>

          {/* Level Upgrade Request */}
          {!isAdmin && (
            <div className="pt-5 space-y-3" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
              <div className="flex items-center justify-between">
                <h3 className="font-serif-editorial text-lg font-semibold">Request Level Upgrade</h3>
                {pendingReq && (
                  <span className="font-mono-code text-xs px-2 py-0.5 rounded-xs" style={{ backgroundColor: "var(--amber-light)", color: "var(--amber)" }}>
                    Pending: {pendingReq.requestedLevel}L
                  </span>
                )}
              </div>
              <form onSubmit={handleLevelRequest} className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <select className="field-input" required value={reqLevel} onChange={(e) => setReqLevel(e.target.value)}>
                    <option value="">Target Level</option>
                    {["100", "200", "300", "400", "500"].map((l) => (
                      <option key={l} value={l}>{l} Level</option>
                    ))}
                  </select>
                  <input
                    className="field-input"
                    required
                    placeholder="Reason (e.g. Promoted to 200L)"
                    value={reqReason}
                    onChange={(e) => setReqReason(e.target.value)}
                  />
                </div>
                <button type="submit" disabled={submittingReq} className="btn-outline w-full">
                  {submittingReq ? "Submitting…" : "Submit Level Upgrade Request"}
                </button>
              </form>
            </div>
          )}

          {/* Native Account Deletion & Session Control */}
          <div className="pt-5 space-y-3" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs min-w-0 flex-1" style={{ color: "var(--ink-muted)" }}>
                <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: "var(--red)" }} />
                <span>Sign out of this device or permanently delete your account</span>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteConfirm((prev) => !prev)}
                className="btn-outline text-xs py-1.5 shrink-0"
              >
                {showDeleteConfirm ? "Close" : "Manage / Delete Account"}
              </button>
            </div>

            {showDeleteConfirm && (
              <div
                className="surface-inset p-4 space-y-3"
                style={{ border: "1px solid var(--paper-ruled)" }}
              >
                <p className="text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                  Deleting your account permanently removes your profile, saved bookmarks, and practice test history.
                  This action cannot be undone.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => signOut({ redirectUrl: "/" })}
                    className="btn-outline text-xs py-1.5"
                  >
                    Sign Out
                  </button>
                  {profile?.role !== "superuser" && (
                    <button
                      type="button"
                      disabled={deletingAccount}
                      onClick={async () => {
                        setDeletingAccount(true);
                        try {
                          const res = await fetch("/api/profile", { method: "DELETE" });
                          const json = await res.json().catch(() => ({}));
                          if (res.ok) {
                            showToast("success", "Your account has been deleted.");
                            await signOut({ redirectUrl: "/" });
                          } else {
                            showToast(
                              "error",
                              toFriendlyError(json.error, "Could not delete account right now — we are working on it.")
                            );
                          }
                        } catch {
                          showToast("error", "Something went wrong on our end — we are working on it.");
                        } finally {
                          setDeletingAccount(false);
                        }
                      }}
                      className="text-xs font-medium px-3 py-1.5 rounded-xs transition-opacity"
                      style={{
                        backgroundColor: "var(--red-light)",
                        color: "var(--red)",
                        border: "1px solid var(--red)",
                      }}
                    >
                      {deletingAccount ? "Deleting…" : "Permanently Delete Account"}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Direct Login Credentials + Contributions Ledger */}
        <div className="space-y-6 min-w-0">
          {/* Direct Username & Password Credentials Card */}
          <div className="surface-card p-4 sm:p-6 space-y-5 anim-fade-up anim-delay-2 min-w-0">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4" style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
              <div className="flex items-start gap-2.5">
                <span
                  className="w-9 h-9 rounded-xs inline-flex items-center justify-center shrink-0 mt-0.5"
                  style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                >
                  <KeyRound className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="font-serif-editorial text-xl font-semibold">
                    Direct Sign-In Credentials
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                    Set a username and password so you can log in directly without opening your email for a code.
                  </p>
                </div>
              </div>

              <span
                key={profile?.hasPassword ? "synced" : "unsynced"}
                className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs inline-flex items-center gap-1 anim-pop-in"
                style={{
                  backgroundColor: profile?.hasPassword ? "var(--sage-light)" : "var(--amber-light)",
                  color: profile?.hasPassword ? "var(--sage)" : "var(--amber)",
                }}
              >
                {profile?.hasPassword ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" /> Password Synced
                  </>
                ) : (
                  "No Password Set Yet"
                )}
              </span>
            </div>

            <form onSubmit={handleSaveCredentials} className="space-y-4">
              <div>
                <label className="field-label" htmlFor="credUsername">
                  Username
                </label>
                <input
                  id="credUsername"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. debugayo"
                  className="field-input font-mono-code text-sm"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
                <div className="text-[11px] mt-1" style={{ color: "var(--ink-muted)" }}>
                  3–24 characters (letters, numbers, <code>_</code>, <code>.</code>, or <code>-</code>). Use this instead of typing your full email at sign-in.
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="field-label" htmlFor="credNewPass">
                    {profile?.hasPassword ? "Update Password" : "Create Password"}
                  </label>
                  <div className="relative">
                    <input
                      id="credNewPass"
                      name="new-password"
                      type={showNewPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Min. 8 characters"
                      className="field-input pr-9"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                      style={{ color: "var(--ink-muted)" }}
                      aria-label="Toggle password visibility"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="field-label" htmlFor="credConfirmPass">
                    Confirm Password
                  </label>
                  <input
                    id="credConfirmPass"
                    type={showNewPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Repeat password"
                    className="field-input"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>
              </div>

              <button type="submit" disabled={savingCreds} className="btn-sage w-full justify-center">
                {savingCreds ? "Syncing Credentials…" : "Sync Username & Password"}
              </button>
            </form>
          </div>

          {/* Contributions Ledger */}
          <div id="contributions" className="surface-card p-4 sm:p-6 space-y-5 scroll-mt-20 anim-fade-up anim-delay-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3" style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
              <div>
                <h2 className="font-serif-editorial text-xl font-semibold">Contributions Ledger</h2>
                <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                  {myMaterials.length} Uploaded File{myMaterials.length !== 1 ? "s" : ""} · {myQuestions.length} Past Question{myQuestions.length !== 1 ? "s" : ""}
                </p>
              </div>
              {myMaterials.length > 0 && (
                <Link
                  href="/app/materials?filter=mine"
                  className="font-mono-code text-xs inline-flex items-center gap-1"
                  style={{ color: "var(--sage)" }}
                >
                  My Uploads <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <TiltCard className="surface-inset p-4">
                <CountUp value={totalSentCount} className="font-mono-code text-2xl font-bold block" />
                <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Total Sent</div>
              </TiltCard>
              <TiltCard className="surface-inset p-4">
                <CountUp value={approvedCount} className="font-mono-code text-2xl font-bold block" style={{ color: "var(--sage)" }} />
                <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Approved &amp; Live</div>
              </TiltCard>
              <TiltCard className="surface-inset p-4">
                <CountUp value={pendingCount} className="font-mono-code text-2xl font-bold block" style={{ color: "var(--amber)" }} />
                <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Under Review</div>
              </TiltCard>
              <TiltCard className="surface-inset p-4">
                <CountUp value={rejectedCount} className="font-mono-code text-2xl font-bold block" style={{ color: "var(--red)" }} />
                <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Needs Revision</div>
              </TiltCard>
            </div>

            {totalSentCount > 0 && (
              <div className="space-y-2">
                <div className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
                  Recent Items Sent by You
                </div>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {myMaterials.slice(0, 6).map((m) => (
                    <a
                      key={`m-${m.id}`}
                      href={`/api/materials/${m.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="surface-inset p-3 flex items-center justify-between gap-3 hover:opacity-90 transition-opacity"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 shrink-0" style={{ color: "var(--sage)" }} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{m.title}</div>
                          <div className="font-mono-code text-[11px] truncate" style={{ color: "var(--ink-muted)" }}>
                            {m.level}L · {m.course}
                            {m.fileSize ? ` · ${formatBytes(m.fileSize)}` : ""}
                          </div>
                        </div>
                      </div>
                      <span
                        className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor:
                            m.status === "approved"
                              ? "var(--sage-light)"
                              : m.status === "rejected"
                              ? "var(--red-light)"
                              : "var(--amber-light)",
                          color:
                            m.status === "approved"
                              ? "var(--sage)"
                              : m.status === "rejected"
                              ? "var(--red)"
                              : "var(--amber)",
                        }}
                      >
                        {m.status === "approved" ? "Live" : m.status === "rejected" ? "Revision" : "Pending"}
                      </span>
                    </a>
                  ))}
                  {myQuestions.slice(0, 6).map((q) => (
                    <Link
                      key={`q-${q.id}`}
                      href={`/app/questions/${q.level}?course=${encodeURIComponent(q.course)}&tab=questions`}
                      className="surface-inset p-3 flex items-center justify-between gap-3 hover:opacity-90 transition-opacity"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{q.question}</div>
                        <div className="font-mono-code text-[11px] truncate" style={{ color: "var(--ink-muted)" }}>
                          {q.level}L · {q.course} · Question
                        </div>
                      </div>
                      <span
                        className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-xs shrink-0"
                        style={{
                          backgroundColor:
                            q.status === "approved"
                              ? "var(--sage-light)"
                              : q.status === "rejected"
                              ? "var(--red-light)"
                              : "var(--amber-light)",
                          color:
                            q.status === "approved"
                              ? "var(--sage)"
                              : q.status === "rejected"
                              ? "var(--red)"
                              : "var(--amber)",
                        }}
                      >
                        {q.status === "approved" ? "Live" : q.status === "rejected" ? "Revision" : "Pending"}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="surface-inset p-4 text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
              <strong>Quality Assurance Protocol:</strong> All student-contributed past questions and uploaded study files
              undergo peer moderation by fellowship academic leads before publishing across all levels.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
