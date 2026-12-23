"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FileText,
  Download,
  Eye,
  PlusCircle,
  Search,
  ExternalLink,
} from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { formatBytes } from "@/lib/materials-validation";
import {
  getMaterialDownloadUrl,
  getMaterialFormatBadge,
  getMaterialViewUrl,
  MaterialPreviewModal,
  type PreviewableMaterial,
} from "@/components/MaterialPreviewModal";

interface MaterialItem extends PreviewableMaterial {
  fileUrl: string;
}

type LibraryTab = "all" | "pq" | "notes" | "mine";

function MaterialsLibraryContent() {
  const searchParams = useSearchParams();
  const initialFilter = searchParams.get("filter");
  const initialCourse = searchParams.get("course") || "";

  const { profile, isAdmin } = useScholarProfile();
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [courseFilter, setCourseFilter] = useState(initialCourse);
  const [levelFilter, setLevelFilter] = useState("");
  const [tab, setTab] = useState<LibraryTab>(
    initialFilter === "mine" ? "mine" : "all"
  );
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<MaterialItem | null>(null);

  useEffect(() => {
    if (initialFilter === "mine") {
      setTab("mine");
    }
  }, [initialFilter]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/materials")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => {
        if (!active) return;
        setMaterials(j.data || []);
      })
      .catch(() => {
        if (active) setMaterials([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.level]);

  const myUploads = profile?.clerkId
    ? materials.filter((m) => m.userId === profile.clerkId)
    : [];
  const pqFiles = materials.filter((m) => m.type === "Past Question PDF");
  const noteFiles = materials.filter((m) => m.type !== "Past Question PDF");

  const courses = Array.from(
    new Set(materials.map((m) => m.course.trim()).filter(Boolean))
  ).sort();

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filtered = materials.filter((m) => {
    if (tab === "pq" && m.type !== "Past Question PDF") return false;
    if (tab === "notes" && m.type === "Past Question PDF") return false;
    if (tab === "mine" && (!profile?.clerkId || m.userId !== profile.clerkId))
      return false;
    if (levelFilter && m.level !== levelFilter) return false;
    if (courseFilter && m.course.trim() !== courseFilter) return false;
    if (normalizedSearch) {
      const hay = `${m.title} ${m.course} ${m.code || ""} ${
        m.fileName || ""
      } ${m.type}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const tabs: Array<{ id: LibraryTab; label: string; count: number }> = [
    { id: "all", label: "All Files", count: materials.length },
    { id: "pq", label: "Past Question PDFs", count: pqFiles.length },
    { id: "notes", label: "Lecture Notes & Books", count: noteFiles.length },
    { id: "mine", label: "My Uploads", count: myUploads.length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p
            className="font-mono-code text-xs uppercase tracking-wider mb-1"
            style={{ color: "var(--sage)" }}
          >
            {isAdmin
              ? "All Levels Archive"
              : `${profile?.level || "100"} Level Archive`}{" "}
            · {myUploads.length} sent by you
          </p>
          <h1 className="font-serif-editorial text-3xl font-semibold">
            Uploaded Files Library
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Read PDFs inline or download past question sets, lecture notes, and reference handouts.
          </p>
        </div>
        <Link href="/app/contribute" className="btn-ink">
          <PlusCircle className="w-4 h-4" /> Upload Material
        </Link>
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="px-3 py-1.5 text-xs font-semibold rounded-xs cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                style={{
                  backgroundColor: active ? "var(--ink)" : "var(--paper)",
                  color: active ? "var(--paper)" : "var(--ink)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                <span>{t.label}</span>
                <span
                  className="font-mono-code text-[11px] px-1.5 py-0.2 rounded-xs"
                  style={{
                    backgroundColor: active
                      ? "rgba(255,255,255,0.16)"
                      : "var(--paper-darker)",
                  }}
                >
                  {loading ? "…" : t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--ink-muted)" }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, course, or file name…"
              className="field-input pl-9"
            />
          </div>

          <select
            className="field-input"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="">All Courses</option>
            {courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          {isAdmin && (
            <select
              className="field-input"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
            >
              <option value="">All Academic Levels</option>
              {["100", "200", "300", "400", "500"].map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl} Level
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card p-5 h-40 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-3">
          <FileText
            className="w-8 h-8 mx-auto"
            style={{ color: "var(--ink-faint)" }}
          />
          <div>
            <h3 className="font-serif-editorial text-lg font-semibold">
              {tab === "mine"
                ? "You have not uploaded any files yet"
                : "No matching study files found"}
            </h3>
            <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
              {tab === "mine"
                ? "Files you upload appear here immediately with their live approval status."
                : "Try clearing your search filter or upload a new material."}
            </p>
          </div>
          <div className="pt-1">
            <Link href="/app/contribute" className="btn-ink text-xs">
              <PlusCircle className="w-3.5 h-3.5" /> Upload Material
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((m) => {
            const badge = getMaterialFormatBadge(m);
            const isMine = Boolean(
              profile?.clerkId && m.userId === profile.clerkId
            );
            return (
              <div
                key={m.id}
                className="surface-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor: "var(--sage-light)",
                          color: "var(--sage)",
                        }}
                      >
                        {m.level}L · {badge}
                      </span>
                      <span
                        className="font-mono-code text-[11px]"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {m.type}
                      </span>
                    </div>

                    {isMine && (
                      <span
                        className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor:
                            m.status === "pending"
                              ? "var(--amber-light)"
                              : m.status === "rejected"
                              ? "var(--red-light)"
                              : "var(--sage-light)",
                          color:
                            m.status === "pending"
                              ? "var(--amber)"
                              : m.status === "rejected"
                              ? "var(--red)"
                              : "var(--sage)",
                        }}
                      >
                        {m.status === "pending"
                          ? "Pending Review"
                          : m.status === "rejected"
                          ? "Needs Revision"
                          : "Live · Sent by you"}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setPreviewItem(m)}
                    className="font-semibold text-base text-left hover:underline line-clamp-2 cursor-pointer"
                  >
                    {m.title}
                  </button>

                  <div
                    className="text-xs space-y-0.5"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    <div>
                      {m.course}
                      {m.code && m.code !== m.course ? ` (${m.code})` : ""}
                      {m.fileSize ? ` · ${formatBytes(m.fileSize)}` : ""}
                    </div>
                    {m.createdAt && (
                      <div className="font-mono-code text-[11px]">
                        Added {new Date(m.createdAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </div>

                <div
                  className="flex items-center gap-2 pt-3"
                  style={{ borderTop: "1px solid var(--paper-ruled)" }}
                >
                  <button
                    type="button"
                    onClick={() => setPreviewItem(m)}
                    className="btn-ink text-xs py-1.5 flex-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Read / Preview
                  </button>
                  <a
                    href={getMaterialViewUrl(m.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-outline text-xs py-1.5 px-2.5"
                    title="Open in new tab"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={getMaterialDownloadUrl(m.id)}
                    className="btn-outline text-xs py-1.5 px-2.5"
                    title="Download file"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <MaterialPreviewModal
        material={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}

export default function MaterialsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="surface-card p-6 h-24 animate-pulse" />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card p-5 h-40 animate-pulse" />
            ))}
          </div>
        </div>
      }
    >
      <MaterialsLibraryContent />
    </Suspense>
  );
}
