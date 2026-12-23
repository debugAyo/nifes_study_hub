"use client";

import React, { useEffect, useState } from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import { Upload, ShieldAlert } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { ThemeSwatchGrid } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";

interface MyQuestion {
  id: number;
  level: string;
  course: string;
  question: string;
  status: string;
}

interface LevelReqItem {
  id: number;
  currentLevel: string;
  requestedLevel: string;
  reason: string;
  status: string;
}

export default function ProfilePage() {
  const { user } = useUser();
  const { openUserProfile } = useClerk();
  const { profile, loading, profileError, isAdmin, refreshProfile } = useScholarProfile();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState("");
  const [department, setDepartment] = useState("");
  const [level, setLevel] = useState("100");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [reqLevel, setReqLevel] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [submittingReq, setSubmittingReq] = useState(false);

  const [myQuestions, setMyQuestions] = useState<MyQuestion[]>([]);
  const [myRequests, setMyRequests] = useState<LevelReqItem[]>([]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || "");
      setDepartment(profile.department || "");
      setLevel(profile.level || "100");
    }
  }, [profile]);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return;
        setMyQuestions(j.myQuestions || []);
        setMyRequests(j.myLevelRequests || []);
      });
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
      const json = await res.json();
      if (res.ok) {
        await refreshProfile();
        showToast("success", "Profile updated!");
      } else {
        showToast("error", json.error || "Failed to update profile.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast("error", "Avatar must be under 2MB.");
      return;
    }
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("avatar", file);
      const res = await fetch("/api/profile", { method: "POST", body: fd });
      const json = await res.json();
      if (res.ok) {
        await refreshProfile();
        showToast("success", "Profile avatar updated!");
      } else {
        showToast("error", json.error || "Avatar upload failed.");
      }
    } finally {
      setUploadingAvatar(false);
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
      const json = await res.json();
      if (res.ok) {
        setMyRequests((prev) => [json.data, ...prev]);
        setReqLevel("");
        setReqReason("");
        showToast("success", "Level upgrade request submitted for Admin approval!");
      } else {
        showToast("error", json.error || "Failed to submit request.");
      }
    } finally {
      setSubmittingReq(false);
    }
  };

  const approvedCount = myQuestions.filter((q) => q.status === "approved").length;
  const pendingCount = myQuestions.filter((q) => q.status === "pending").length;
  const rejectedCount = myQuestions.filter((q) => q.status === "rejected").length;
  const pendingReq = myRequests.find((r) => r.status === "pending");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif-editorial text-3xl font-semibold">Scholar Profile</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Academic identity, theme preferences, level upgrades, and moderation ledger.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        {/* Left: Identity & Settings */}
        <div className="surface-card p-6 space-y-6">
          <div className="flex items-center gap-4 pb-5" style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
            <div
              className="w-16 h-16 rounded-full overflow-hidden flex items-center justify-center shrink-0 font-serif-editorial text-2xl font-semibold"
              style={{
                backgroundColor: "var(--sage-light)",
                color: "var(--sage)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={fullName} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                initial
              )}
            </div>
            <div>
              <label className="btn-outline text-xs py-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploadingAvatar ? "Uploading…" : avatarUrl ? "Change Avatar" : "Upload Avatar"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
              </label>
              <div className="text-[11px] mt-1.5" style={{ color: "var(--ink-muted)" }}>
                JPG, PNG, or WebP. Max 2MB (Cloudflare R2).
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
                  <span>Profile sync issue: {profileError}</span>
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
                  ? "Profile Sync Error"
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

          {/* Account Security & Delete Account (Clerk) */}
          <div className="pt-5 flex items-center justify-between gap-3" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
            <div className="flex items-center gap-2 text-xs" style={{ color: "var(--ink-muted)" }}>
              <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: "var(--red)" }} />
              <span>Password, 2FA, or permanent Account Deletion</span>
            </div>
            <button type="button" onClick={() => openUserProfile()} className="btn-outline text-xs py-1.5 shrink-0">
              Manage / Delete Account
            </button>
          </div>
        </div>

        {/* Right: Contributions Ledger */}
        <div className="surface-card p-6 space-y-5">
          <div className="pb-3" style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
            <h2 className="font-serif-editorial text-xl font-semibold">Contributions Ledger</h2>
            <p className="text-xs" style={{ color: "var(--ink-muted)" }}>Real-time moderation audit</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="surface-inset p-4">
              <div className="font-mono-code text-2xl font-bold">{myQuestions.length}</div>
              <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Total Submitted</div>
            </div>
            <div className="surface-inset p-4">
              <div className="font-mono-code text-2xl font-bold" style={{ color: "var(--sage)" }}>{approvedCount}</div>
              <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Approved &amp; Live</div>
            </div>
            <div className="surface-inset p-4">
              <div className="font-mono-code text-2xl font-bold" style={{ color: "var(--amber)" }}>{pendingCount}</div>
              <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Under Review</div>
            </div>
            <div className="surface-inset p-4">
              <div className="font-mono-code text-2xl font-bold" style={{ color: "var(--red)" }}>{rejectedCount}</div>
              <div className="text-[11px] uppercase mt-1" style={{ color: "var(--ink-muted)" }}>Needs Revision</div>
            </div>
          </div>

          <div className="surface-inset p-4 text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
            <strong>Quality Assurance Protocol:</strong> All student-contributed past questions undergo executive peer
            moderation by fellowship academic leads before publishing across 100L–500L archives.
          </div>
        </div>
      </div>
    </div>
  );
}
