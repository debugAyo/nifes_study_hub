"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Shield, Check, X, Download, Send, Copy } from "lucide-react";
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

interface PendingQuestion {
  id: number;
  level: string;
  course: string;
  code: string;
  question: string;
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
  level: string;
  role: "user" | "admin" | "superuser";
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
  createdAt: string;
}

export default function AdminPage() {
  const { profile, isAdmin, isSuperuser } = useScholarProfile();
  const { showToast } = useToast();

  const isPrelaunch =
    (process.env.NEXT_PUBLIC_PRELAUNCH_MODE ?? "true").toLowerCase() !== "false";

  const [tab, setTab] = useState<"moderation" | "users" | "waitlist">(
    isPrelaunch ? "waitlist" : "moderation"
  );
  const [pQuestions, setPQuestions] = useState<PendingQuestion[]>([]);
  const [pMaterials, setPMaterials] = useState<PendingMaterial[]>([]);
  const [pLevelReqs, setPLevelReqs] = useState<PendingLevelReq[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [waitlist, setWaitlist] = useState<WaitlistRow[]>([]);
  const [waitlistQuery, setWaitlistQuery] = useState("");
  const [waitlistLevel, setWaitlistLevel] = useState("all");
  const [confirmingBlast, setConfirmingBlast] = useState(false);
  const [sendingBlast, setSendingBlast] = useState(false);
  const [sendingTestBlast, setSendingTestBlast] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [modRes, usrRes, waitRes] = await Promise.all([
        fetch("/api/admin/moderation"),
        fetch("/api/admin/users"),
        fetch("/api/waitlist"),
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
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadData();
  }, [isAdmin, loadData]);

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
      showToast("success", `Item ${decision}!`);
      loadData();
    } else {
      showToast("error", "Moderation update failed.");
    }
  };

  const handleRoleChange = async (clerkId: string, role: string) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clerkId, role }),
    });
    if (res.ok) {
      showToast("success", `Role updated to ${role}`);
      loadData();
    } else {
      const j = await res.json().catch(() => ({}));
      showToast("error", j.error || "Could not update role.");
    }
  };

  const filteredWaitlist = useMemo(() => {
    const q = waitlistQuery.trim().toLowerCase();
    return waitlist.filter((w) => {
      if (waitlistLevel !== "all" && w.level !== waitlistLevel) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.email.toLowerCase().includes(q) ||
        w.department.toLowerCase().includes(q)
      );
    });
  }, [waitlist, waitlistQuery, waitlistLevel]);

  const pendingLaunchCount = useMemo(
    () => waitlist.filter((w) => w.emailVerified && !w.launchEmailSent).length,
    [waitlist]
  );

  const sentLaunchCount = useMemo(
    () => waitlist.filter((w) => w.launchEmailSent).length,
    [waitlist]
  );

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
        loadData();
      } else {
        showToast("error", j.error || "Launch announcement send failed.");
      }
    } finally {
      setSendingBlast(false);
    }
  };

  const handleCopyWhatsAppText = async () => {
    try {
      await navigator.clipboard.writeText(WHATSAPP_LAUNCH_BROADCAST);
      showToast("success", "WhatsApp launch message copied to clipboard.");
    } catch {
      showToast("error", "Could not access clipboard.");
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

  if (!isAdmin) {
    return (
      <div className="surface-card p-10 text-center max-w-md mx-auto mt-10">
        <Shield className="w-8 h-8 mx-auto mb-2" style={{ color: "var(--red)" }} />
        <h1 className="font-serif-editorial text-2xl font-semibold">Admin Privileges Required</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          This panel is restricted to NIFES Academic Admins and Executive Superusers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif-editorial text-3xl font-semibold">Admin Panel</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Review pending questions, materials, level upgrade requests, and manage fellowship roles.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setTab("moderation")} className={tab === "moderation" ? "btn-ink" : "btn-outline"}>
          Pending Review ({pQuestions.length + pMaterials.length + pLevelReqs.length})
        </button>
        <button type="button" onClick={() => setTab("users")} className={tab === "users" ? "btn-ink" : "btn-outline"}>
          Users ({users.length})
        </button>
        <button type="button" onClick={() => setTab("waitlist")} className={tab === "waitlist" ? "btn-ink" : "btn-outline"}>
          Pre-Registrations ({waitlist.length})
        </button>
      </div>

      {loading ? (
        <div className="surface-card p-8 animate-pulse h-40" />
      ) : tab === "moderation" ? (
        <div className="space-y-6">
          {/* Level Upgrade Requests */}
          <section className="surface-card p-5 space-y-3">
            <h2 className="font-serif-editorial text-lg font-semibold">
              Pending Level Upgrade Requests ({pLevelReqs.length})
            </h2>
            {pLevelReqs.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--ink-muted)" }}>No pending level upgrade requests.</p>
            ) : (
              <div className="space-y-2.5">
                {pLevelReqs.map((r) => (
                  <div key={r.id} className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm">
                        {r.fullName} · {r.currentLevel}L → {r.requestedLevel}L
                      </div>
                      <div className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>{r.reason}</div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleModerate("level_requests", r.id, "approved")} className="btn-sage text-xs py-1.5">
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button type="button" onClick={() => handleModerate("level_requests", r.id, "rejected")} className="btn-outline text-xs py-1.5" style={{ color: "var(--red)" }}>
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending Questions */}
          <section className="surface-card p-5 space-y-3">
            <h2 className="font-serif-editorial text-lg font-semibold">
              Pending Past Questions ({pQuestions.length})
            </h2>
            {pQuestions.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--ink-muted)" }}>No pending questions.</p>
            ) : (
              <div className="space-y-2.5">
                {pQuestions.map((q) => (
                  <div key={q.id} className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-mono-code text-xs font-semibold">{q.level}L · {q.course} {q.code ? `(${q.code})` : ""}</div>
                      <div className="text-sm mt-1">{q.question}</div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleModerate("questions", q.id, "approved")} className="btn-sage text-xs py-1.5">Approve</button>
                      <button type="button" onClick={() => handleModerate("questions", q.id, "rejected")} className="btn-outline text-xs py-1.5" style={{ color: "var(--red)" }}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending Materials */}
          <section className="surface-card p-5 space-y-3">
            <h2 className="font-serif-editorial text-lg font-semibold">
              Pending Course Materials ({pMaterials.length})
            </h2>
            {pMaterials.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--ink-muted)" }}>No pending materials.</p>
            ) : (
              <div className="space-y-2.5">
                {pMaterials.map((m) => (
                  <div key={m.id} className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-semibold text-sm">{m.title}</div>
                      <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                        {m.level}L · {m.course} ·{" "}
                        <a href={m.fileUrl} target="_blank" rel="noopener noreferrer" style={{ color: "var(--sage)" }}>
                          Preview File ↗
                        </a>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => handleModerate("materials", m.id, "approved")} className="btn-sage text-xs py-1.5">Approve</button>
                      <button type="button" onClick={() => handleModerate("materials", m.id, "rejected")} className="btn-outline text-xs py-1.5" style={{ color: "var(--red)" }}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : tab === "users" ? (
        <div className="surface-card p-5 overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--paper-ruled)", color: "var(--ink-muted)" }} className="font-mono-code text-xs uppercase">
                <th className="py-2 pr-4">Scholar</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Level</th>
                <th className="py-2">Role</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.clerkId} style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
                  <td className="py-3 pr-4 font-medium">{u.fullName}</td>
                  <td className="py-3 pr-4 font-mono-code text-xs">{u.email}</td>
                  <td className="py-3 pr-4 font-mono-code text-xs">{u.level}L</td>
                  <td className="py-3">
                    {isSuperuser && u.clerkId !== profile?.clerkId ? (
                      <select
                        className="field-input w-36 py-1 text-xs"
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.clerkId, e.target.value)}
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                        <option value="superuser">superuser</option>
                      </select>
                    ) : (
                      <span className="font-mono-code text-xs">{u.role}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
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
                    {pendingLaunchCount} verified registrant(s) queued · {sentLaunchCount} already notified (max 100 per send).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyWhatsAppText}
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
                    <strong>{Math.min(100, pendingLaunchCount)}</strong> verified registrant(s) now? Make sure{" "}
                    <code>NEXT_PUBLIC_PRELAUNCH_MODE=false</code> is live first.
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

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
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
                <option value="100">100 Level</option>
                <option value="200">200 Level</option>
                <option value="300">300 Level</option>
                <option value="400">400 Level</option>
                <option value="500">500 Level</option>
              </select>
            </div>
            <button type="button" onClick={handleExportWaitlistCsv} className="btn-outline text-xs">
              <Download className="w-3.5 h-3.5" /> Export CSV ({filteredWaitlist.length})
            </button>
          </div>

          {filteredWaitlist.length === 0 ? (
            <p className="text-sm py-4" style={{ color: "var(--ink-muted)" }}>
              No pre-registrations found yet. Share <code>/register</code> with students to start collecting signups.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr
                    style={{ borderBottom: "1px solid var(--paper-ruled)", color: "var(--ink-muted)" }}
                    className="font-mono-code text-xs uppercase"
                  >
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Level</th>
                    <th className="py-2 pr-4">Department</th>
                    <th className="py-2 pr-4">WhatsApp</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 pr-4">Launch Email</th>
                    <th className="py-2">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWaitlist.map((w) => (
                    <tr key={w.id} style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
                      <td className="py-3 pr-4 font-medium">{w.fullName}</td>
                      <td className="py-3 pr-4 font-mono-code text-xs">{w.email}</td>
                      <td className="py-3 pr-4 font-mono-code text-xs">{w.level}L</td>
                      <td className="py-3 pr-4 text-xs">{w.department}</td>
                      <td className="py-3 pr-4 font-mono-code text-xs">{w.whatsappPhone || "—"}</td>
                      <td className="py-3 pr-4">
                        <span
                          className="font-mono-code text-[11px] px-2 py-0.5 rounded-xs"
                          style={{
                            backgroundColor: w.emailVerified ? "var(--sage-light)" : "var(--amber-light)",
                            color: w.emailVerified ? "var(--sage)" : "var(--amber)",
                          }}
                        >
                          {w.emailVerified ? "Verified" : "Pending Email"}
                        </span>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className="font-mono-code text-[11px] px-2 py-0.5 rounded-xs"
                          style={{
                            backgroundColor: w.launchEmailSent ? "var(--sage-light)" : "var(--paper-darker)",
                            color: w.launchEmailSent ? "var(--sage)" : "var(--ink-muted)",
                          }}
                        >
                          {w.launchEmailSent ? "Sent" : "Not Sent"}
                        </span>
                      </td>
                      <td className="py-3 font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
                        {new Date(w.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
