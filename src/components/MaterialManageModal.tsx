"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Lock, Plus, Search, Shield, Trash2, X } from "lucide-react";
import type { MaterialAccessMode } from "@/lib/material-access";

export interface ManageableMaterial {
  id: number;
  title: string;
  course: string;
  level: string;
  status?: string | null;
  accessMode?: string | null;
  restrictedUserIds?: string[] | null;
}

interface PortalUserOption {
  clerkId: string;
  fullName: string;
  email: string;
  level: string;
  role: string;
}

interface MaterialManageModalProps {
  material: ManageableMaterial | null;
  onClose: () => void;
  onUpdated: (updated: ManageableMaterial) => void;
  onDeleted: (id: number) => void;
}

export function MaterialManageModal({
  material,
  onClose,
  onUpdated,
  onDeleted,
}: MaterialManageModalProps) {
  const [status, setStatus] = useState<"approved" | "pending" | "rejected">("approved");
  const [accessMode, setAccessMode] = useState<MaterialAccessMode>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [manualEmail, setManualEmail] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [portalUsers, setPortalUsers] = useState<PortalUserOption[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!material) return;
    setStatus(
      material.status === "pending" || material.status === "rejected"
        ? material.status
        : "approved"
    );
    const mode = (material.accessMode || "all") as MaterialAccessMode;
    setAccessMode(mode);
    setSelectedIds(
      Array.isArray(material.restrictedUserIds) ? [...material.restrictedUserIds] : []
    );
    setConfirmDelete(false);
    setErrorMsg(null);
    setUserSearch("");
    setManualEmail("");
  }, [material]);

  useEffect(() => {
    if (!material) return;
    let active = true;
    setLoadingUsers(true);
    fetch("/api/admin/users", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => {
        if (!active) return;
        const rows = Array.isArray(j.data) ? (j.data as PortalUserOption[]) : [];
        setPortalUsers(rows.filter((u) => u.role === "user"));
      })
      .catch(() => {
        if (active) setPortalUsers([]);
      })
      .finally(() => {
        if (active) setLoadingUsers(false);
      });
    return () => {
      active = false;
    };
  }, [material]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return portalUsers;
    return portalUsers.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.level.toLowerCase().includes(q)
    );
  }, [portalUsers, userSearch]);

  if (!material) return null;

  const needsUserList =
    accessMode === "restricted_block" || accessMode === "restricted_allow";

  const toggleUser = (value: string) => {
    setSelectedIds((prev) =>
      prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]
    );
  };

  const addManualEmail = () => {
    const clean = manualEmail.trim().toLowerCase();
    if (!clean || !clean.includes("@")) return;
    setSelectedIds((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setManualEmail("");
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/materials/${material.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          accessMode,
          restrictedUserIds: needsUserList ? selectedIds : [],
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || "Could not update PDF settings.");
        return;
      }
      onUpdated(json.data);
      onClose();
    } catch {
      setErrorMsg("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/materials/${material.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(json.error || "Could not delete PDF.");
        return;
      }
      onDeleted(material.id);
      onClose();
    } catch {
      setErrorMsg("Network error while deleting PDF.");
    } finally {
      setDeleting(false);
    }
  };

  const customEmails = selectedIds.filter(
    (id) => !portalUsers.some((u) => u.clerkId === id)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="surface-card max-w-lg w-full p-6 shadow-2xl space-y-5 my-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div
              className="font-mono-code text-[11px] uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: "var(--amber)" }}
            >
              <Shield className="w-3.5 h-3.5" /> Admin Document Controls
            </div>
            <h2 className="font-serif-editorial text-xl font-semibold mt-1 line-clamp-2">
              {material.title}
            </h2>
            <div className="font-mono-code text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
              {material.course} · {material.level}L
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 cursor-pointer"
            style={{ color: "var(--ink-muted)" }}
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div
            className="p-3 rounded-xs text-xs font-medium"
            style={{
              backgroundColor: "var(--red-light)",
              color: "var(--red)",
              border: "1px solid var(--red)",
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Publication Status (Live vs Pending) */}
        <div className="space-y-2">
          <label className="field-label">Publication Status</label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: "approved", label: "Approved (Live)" },
                { id: "pending", label: "Pending (Hidden)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatus(opt.id)}
                className="py-2 px-3 rounded-xs text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: status === opt.id ? "var(--ink)" : "var(--paper)",
                  color: status === opt.id ? "var(--paper)" : "var(--ink-soft)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Access Restriction Mode */}
        <div className="space-y-2">
          <label className="field-label">Who Can View / Download This PDF</label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: "all", label: "All Level Scholars" },
                { id: "restricted_block", label: "Block Selected Users" },
                { id: "restricted_allow", label: "Only Selected Users" },
                { id: "admin_only", label: "Admins Only" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAccessMode(opt.id)}
                className="py-2 px-3 rounded-xs text-xs font-semibold cursor-pointer text-left"
                style={{
                  backgroundColor:
                    accessMode === opt.id ? "var(--sage-light)" : "var(--paper)",
                  color: accessMode === opt.id ? "var(--sage)" : "var(--ink-soft)",
                  border: `1px solid ${
                    accessMode === opt.id ? "var(--sage)" : "var(--paper-ruled)"
                  }`,
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Per-User Picker */}
        {needsUserList && (
          <div className="surface-inset p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
                {accessMode === "restricted_block"
                  ? "Users Blocked From This PDF"
                  : "Users Allowed to View This PDF"}{" "}
                ({selectedIds.length})
              </span>
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                style={{ color: "var(--ink-muted)" }}
              />
              <input
                className="field-input pl-8 text-xs py-1.5"
                placeholder="Search scholar by name or email..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>

            <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
              {loadingUsers ? (
                <div className="text-xs py-2" style={{ color: "var(--ink-muted)" }}>
                  Loading portal scholars...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="text-xs py-2" style={{ color: "var(--ink-muted)" }}>
                  No scholar accounts found. You can also add an email below.
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const checked =
                    selectedIds.includes(u.clerkId) ||
                    selectedIds.includes(u.email.toLowerCase());
                  return (
                    <label
                      key={u.clerkId}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xs cursor-pointer text-xs"
                      style={{
                        backgroundColor: checked
                          ? "var(--paper-darker)"
                          : "var(--paper-bright)",
                        border: "1px solid var(--paper-ruled)",
                      }}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleUser(u.clerkId)}
                        />
                        <span className="truncate font-medium">{u.fullName}</span>
                        <span
                          className="font-mono-code text-[10px] truncate"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {u.email}
                        </span>
                      </span>
                      <span
                        className="font-mono-code text-[10px] shrink-0"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {u.level}L
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            {/* Add by Email (even before they sign in) */}
            <div className="flex gap-2">
              <input
                type="email"
                className="field-input text-xs py-1.5"
                placeholder="Or add user email (e.g. student@gmail.com)"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addManualEmail();
                  }
                }}
              />
              <button
                type="button"
                onClick={addManualEmail}
                className="btn-outline text-xs py-1.5 px-3 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>

            {customEmails.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {customEmails.map((em) => (
                  <span
                    key={em}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs font-mono-code text-[10px]"
                    style={{
                      backgroundColor: "var(--amber-light)",
                      color: "var(--amber)",
                    }}
                  >
                    {em}
                    <button
                      type="button"
                      onClick={() => toggleUser(em)}
                      className="cursor-pointer"
                      aria-label={`Remove ${em}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Save Button */}
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-outline text-xs">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn-sage text-xs"
          >
            <Lock className="w-3.5 h-3.5" />
            {saving ? "Saving..." : "Save Access Settings"}
          </button>
        </div>

        {/* Permanent Delete Zone */}
        <div
          className="pt-4 space-y-2.5"
          style={{ borderTop: "1px solid var(--paper-ruled)" }}
        >
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="btn-outline text-xs w-full justify-center"
              style={{ color: "var(--red)", borderColor: "var(--red)" }}
            >
              <Trash2 className="w-3.5 h-3.5" /> Permanently Delete This PDF
            </button>
          ) : (
            <div
              className="p-3 rounded-xs space-y-2.5"
              style={{
                backgroundColor: "var(--red-light)",
                border: "1px solid var(--red)",
              }}
            >
              <p className="text-xs font-medium" style={{ color: "var(--red)" }}>
                Permanently delete &quot;{material.title}&quot; from the library and file
                storage? This cannot be undone.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="px-3 py-1.5 rounded-xs text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: "var(--red)", color: "#ffffff" }}
                >
                  {deleting ? "Deleting..." : "Yes, Delete Permanently"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="btn-outline text-xs py-1.5"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
