"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Lock,
  PlusCircle,
  Search,
  Trash2,
} from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import {
  MaterialManageModal,
  type ManageableMaterial,
} from "@/components/MaterialManageModal";
import { formatBytes } from "@/lib/materials-validation";
import {
  getCourseSubtitle,
  recordStudyActivity,
} from "@/lib/study-activity";
import {
  getMaterialDownloadUrl,
  getMaterialFormatBadge,
  getMaterialViewUrl,
  MaterialPreviewModal,
  type PreviewableMaterial,
} from "@/components/MaterialPreviewModal";

interface MaterialItem extends PreviewableMaterial {
  fileUrl: string;
  accessMode?: string | null;
  restrictedUserIds?: string[] | null;
}

type LibraryMode = "folders" | "mine" | "all";
type InsideCourseTab = "all" | "pq" | "notes" | "textbooks";

interface CourseFolderSummary {
  course: string;
  level: string;
  totalFiles: number;
  pqCount: number;
  notesCount: number;
  textbookCount: number;
  otherCount: number;
  totalBytes: number;
}

function MaterialsLibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedCourseParam = searchParams.get("course") || "";
  const filterParam = searchParams.get("filter") || "";

  const { profile, isAdmin } = useScholarProfile();
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [levelFilter, setLevelFilter] = useState("");
  const [mode, setMode] = useState<LibraryMode>(
    filterParam === "mine" ? "mine" : "folders"
  );
  const [courseTab, setCourseTab] = useState<InsideCourseTab>("all");
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<MaterialItem | null>(null);
  const [manageItem, setManageItem] = useState<MaterialItem | null>(null);

  const handleMaterialUpdated = (updated: ManageableMaterial) => {
    setMaterials((prev) =>
      prev.map((m) => (m.id === updated.id ? { ...m, ...updated } : m))
    );
  };

  const handleMaterialDeleted = (id: number) => {
    setMaterials((prev) => prev.filter((m) => m.id !== id));
    if (previewItem?.id === id) setPreviewItem(null);
  };

  const quickDeletePending = async (item: MaterialItem) => {
    if (!window.confirm(`Permanently delete "${item.title}"?`)) return;
    try {
      const res = await fetch(`/api/materials/${item.id}`, { method: "DELETE" });
      if (res.ok) handleMaterialDeleted(item.id);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (filterParam === "mine") setMode("mine");
    else if (!selectedCourseParam) setMode("folders");
  }, [filterParam, selectedCourseParam]);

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

  const openCourseFolder = (folder: CourseFolderSummary) => {
    setCourseTab("all");
    setSearchQuery("");
    void recordStudyActivity(profile?.clerkId, {
      kind: "course",
      title: `${folder.course} Library`,
      course: folder.course,
      level: folder.level,
      badge: `${folder.totalFiles} Files`,
    });
    router.push(`/app/materials?course=${encodeURIComponent(folder.course)}`);
  };

  const openFilePreview = (item: MaterialItem) => {
    setPreviewItem(item);
    void recordStudyActivity(profile?.clerkId, {
      kind: "file",
      id: item.id,
      title: item.title,
      course: item.course,
      level: item.level,
      badge: getMaterialFormatBadge(item),
    });
  };

  const levelScoped = levelFilter
    ? materials.filter((m) => m.level === levelFilter)
    : materials;

  const myUploads = profile?.clerkId
    ? levelScoped.filter((m) => m.userId === profile.clerkId)
    : [];

  // Build grouped Course Folders map (e.g. CHM 101 -> all CHM 101 files inside one library)
  const folderMap = new Map<string, CourseFolderSummary>();
  levelScoped.forEach((m) => {
    const cleanCourse = m.course.trim();
    const key = cleanCourse.toLowerCase();
    const existing = folderMap.get(key) || {
      course: cleanCourse,
      level: m.level,
      totalFiles: 0,
      pqCount: 0,
      notesCount: 0,
      textbookCount: 0,
      otherCount: 0,
      totalBytes: 0,
    };
    existing.totalFiles += 1;
    existing.totalBytes += Number(m.fileSize || 0);
    if (m.type === "Past Question PDF") existing.pqCount += 1;
    else if (m.type === "Lecture Note") existing.notesCount += 1;
    else if (m.type === "Textbook") existing.textbookCount += 1;
    else existing.otherCount += 1;
    folderMap.set(key, existing);
  });

  const folders = Array.from(folderMap.values()).sort((a, b) =>
    a.course.localeCompare(b.course)
  );

  const normalizedSearch = searchQuery.trim().toLowerCase();

  // INSIDE A DEDICATED COURSE FOLDER (e.g. ?course=CHM%20101)
  if (selectedCourseParam) {
    const courseItems = materials.filter(
      (m) => m.course.trim().toLowerCase() === selectedCourseParam.trim().toLowerCase()
    );
    const courseLevel = courseItems[0]?.level || profile?.level || "100";
    const pqItems = courseItems.filter((m) => m.type === "Past Question PDF");
    const noteItems = courseItems.filter((m) => m.type === "Lecture Note");
    const bookItems = courseItems.filter((m) => m.type === "Textbook");

    const visibleItems = courseItems.filter((m) => {
      if (courseTab === "pq" && m.type !== "Past Question PDF") return false;
      if (courseTab === "notes" && m.type !== "Lecture Note") return false;
      if (courseTab === "textbooks" && m.type !== "Textbook") return false;
      if (normalizedSearch) {
        const hay = `${m.title} ${m.fileName || ""} ${m.type}`.toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });

    const folderTabs: Array<{ id: InsideCourseTab; label: string; count: number }> = [
      { id: "all", label: `All in ${selectedCourseParam}`, count: courseItems.length },
      { id: "pq", label: "Past Question PDFs", count: pqItems.length },
      { id: "notes", label: "Lecture Notes & Slides", count: noteItems.length },
      ...(bookItems.length > 0
        ? [{ id: "textbooks" as const, label: "Textbooks", count: bookItems.length }]
        : []),
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Link
              href="/app/materials"
              className="inline-flex items-center gap-1.5 text-xs mb-3"
              style={{ color: "var(--ink-muted)" }}
            >
              <ArrowLeft className="w-3.5 h-3.5" /> All Course Libraries
            </Link>
            <div className="flex items-center gap-2.5">
              <span
                className="font-mono-code text-xs font-semibold px-2.5 py-1 rounded-xs"
                style={{
                  backgroundColor: "var(--sage-light)",
                  color: "var(--sage)",
                }}
              >
                {courseLevel}L LIBRARY
              </span>
              <span
                className="font-mono-code text-xs"
                style={{ color: "var(--ink-muted)" }}
              >
                {courseItems.length} file{courseItems.length !== 1 ? "s" : ""}
              </span>
            </div>
            <h1 className="font-serif-editorial text-3xl font-semibold mt-2">
              {selectedCourseParam}
            </h1>
            <p className="text-sm mt-0.5" style={{ color: "var(--ink-muted)" }}>
              {getCourseSubtitle(selectedCourseParam)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={`/app/cbt?course=${encodeURIComponent(selectedCourseParam)}`}
              className="btn-sage text-xs"
            >
              <Clock className="w-3.5 h-3.5" /> Practice {selectedCourseParam} CBT
            </Link>
            <Link href="/app/contribute" className="btn-outline text-xs">
              <PlusCircle className="w-3.5 h-3.5" /> Add File
            </Link>
          </div>
        </div>

        {/* Sub-tabs + search inside this course folder */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {folderTabs.map((t) => {
              const active = courseTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCourseTab(t.id)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xs cursor-pointer inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: active ? "var(--ink)" : "var(--paper)",
                    color: active ? "var(--paper)" : "var(--ink)",
                    border: "1px solid var(--paper-ruled)",
                  }}
                >
                  <span>{t.label}</span>
                  <span
                    className="font-mono-code text-[11px] px-1.5 rounded-xs"
                    style={{
                      backgroundColor: active
                        ? "rgba(255,255,255,0.16)"
                        : "var(--paper-darker)",
                    }}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative max-w-md">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--ink-muted)" }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search inside ${selectedCourseParam}…`}
              className="field-input pl-9"
            />
          </div>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card p-5 h-36 animate-pulse" />
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="surface-card p-10 text-center space-y-2">
            <FileText className="w-8 h-8 mx-auto" style={{ color: "var(--ink-faint)" }} />
            <h3 className="font-serif-editorial text-lg font-semibold">
              No matching files inside {selectedCourseParam}
            </h3>
            <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
              Try switching sub-tabs or clearing your search query.
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleItems.map((m) => {
              const badge = getMaterialFormatBadge(m);
              const isMine = Boolean(profile?.clerkId && m.userId === profile.clerkId);
              return (
                <div
                  key={m.id}
                  className="surface-card p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor:
                            m.type === "Past Question PDF"
                              ? "var(--amber-light)"
                              : "var(--sage-light)",
                          color:
                            m.type === "Past Question PDF"
                              ? "var(--amber)"
                              : "var(--sage)",
                        }}
                      >
                        {badge} · {m.type}
                      </span>
                      {((isMine || isAdmin) && m.status === "pending") && (
                        <span
                          className="font-mono-code text-[10px] px-2 py-0.5 rounded-xs"
                          style={{
                            backgroundColor: "var(--amber-light)",
                            color: "var(--amber)",
                          }}
                        >
                          Pending
                        </span>
                      )}
                      {isAdmin && m.accessMode && m.accessMode !== "all" && (
                        <span
                          className="font-mono-code text-[10px] px-2 py-0.5 rounded-xs inline-flex items-center gap-1"
                          style={{
                            backgroundColor: "var(--red-light)",
                            color: "var(--red)",
                          }}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          {m.accessMode === "admin_only"
                            ? "Admins Only"
                            : m.accessMode === "restricted_block"
                            ? `Blocked (${m.restrictedUserIds?.length || 0})`
                            : `Allowed (${m.restrictedUserIds?.length || 0})`}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openFilePreview(m)}
                      className="font-semibold text-base text-left hover:underline line-clamp-2 cursor-pointer"
                    >
                      {m.title}
                    </button>
                    <div className="font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
                      {m.fileSize ? formatBytes(m.fileSize) : ""}
                      {m.createdAt
                        ? ` · Added ${new Date(m.createdAt).toLocaleDateString()}`
                        : ""}
                    </div>
                  </div>
                  <div
                    className="flex items-center gap-2 pt-3"
                    style={{ borderTop: "1px solid var(--paper-ruled)" }}
                  >
                    <button
                      type="button"
                      onClick={() => openFilePreview(m)}
                      className="btn-ink text-xs py-1.5 flex-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Read Inline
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
                      title="Download"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    {isAdmin ? (
                      <button
                        type="button"
                        onClick={() => setManageItem(m)}
                        className="btn-outline text-xs py-1.5 px-2.5 cursor-pointer"
                        title="Restrict access, move to pending, or delete"
                        style={{ color: "var(--amber)" }}
                      >
                        <Lock className="w-3.5 h-3.5" />
                      </button>
                    ) : isMine && m.status === "pending" ? (
                      <button
                        type="button"
                        onClick={() => void quickDeletePending(m)}
                        className="btn-outline text-xs py-1.5 px-2.5 cursor-pointer"
                        title="Delete pending upload"
                        style={{ color: "var(--red)" }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : null}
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
        <MaterialManageModal
          material={manageItem}
          onClose={() => setManageItem(null)}
          onUpdated={handleMaterialUpdated}
          onDeleted={handleMaterialDeleted}
        />
      </div>
    );
  }

  // DEFAULT VIEW: CLEAN COURSE FOLDERS GRID (e.g. CHM 101, MTH 101, PHY 101...)
  const filteredFolders = normalizedSearch
    ? folders.filter((f) => {
        const hay = `${f.course} ${getCourseSubtitle(f.course)}`.toLowerCase();
        return hay.includes(normalizedSearch);
      })
    : folders;

  const flatFilteredFiles = (mode === "mine" ? myUploads : levelScoped).filter(
    (m) => {
      if (!normalizedSearch) return true;
      const hay = `${m.title} ${m.course} ${m.fileName || ""} ${m.type}`.toLowerCase();
      return hay.includes(normalizedSearch);
    }
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p
            className="font-mono-code text-xs uppercase tracking-wider mb-1"
            style={{ color: "var(--sage)" }}
          >
            {isAdmin ? "All Levels Archive" : `${profile?.level || "100"} Level Archive`} ·{" "}
            {folders.length} Course Folder{folders.length !== 1 ? "s" : ""} · {levelScoped.length} Files
          </p>
          <h1 className="font-serif-editorial text-3xl font-semibold">
            Course Libraries
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Everything for each course is grouped inside its own library folder — pick a course to read or download.
          </p>
        </div>
        <Link href="/app/contribute" className="btn-ink">
          <PlusCircle className="w-4 h-4" /> Upload Material
        </Link>
      </div>

      {/* Mode Switch + Search */}
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "folders" as const, label: "Course Folders", count: folders.length },
              { id: "mine" as const, label: "My Uploads", count: myUploads.length },
              { id: "all" as const, label: "Search All Files", count: levelScoped.length },
            ]
          ).map((t) => {
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id)}
                className="px-3 py-1.5 text-xs font-semibold rounded-xs cursor-pointer inline-flex items-center gap-1.5"
                style={{
                  backgroundColor: active ? "var(--ink)" : "var(--paper)",
                  color: active ? "var(--paper)" : "var(--ink)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                <span>{t.label}</span>
                <span
                  className="font-mono-code text-[11px] px-1.5 rounded-xs"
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

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end min-w-[240px]">
          <div className="relative flex-1 max-w-xs">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--ink-muted)" }}
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                mode === "folders"
                  ? "Find course (e.g. CHM 101)…"
                  : "Search files…"
              }
              className="field-input pl-9"
            />
          </div>

          {isAdmin && (
            <select
              className="field-input w-36"
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
            >
              <option value="">All Levels</option>
              {["100", "200", "300", "400", "500"].map((l) => (
                <option key={l} value={l}>
                  {l} Level
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="surface-card p-5 h-36 animate-pulse" />
          ))}
        </div>
      ) : mode === "folders" ? (
        filteredFolders.length === 0 ? (
          <div className="surface-card p-10 text-center space-y-2">
            <FolderOpen className="w-8 h-8 mx-auto" style={{ color: "var(--ink-faint)" }} />
            <h3 className="font-serif-editorial text-lg font-semibold">
              No course folders match your filter
            </h3>
            <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
              {levelFilter && levelFilter !== "100"
                ? `${levelFilter} Level archives are coming soon.`
                : "Try clearing your search or upload a course material."}
            </p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredFolders.map((folder) => (
              <button
                key={folder.course}
                type="button"
                onClick={() => openCourseFolder(folder)}
                className="surface-card p-5 text-left flex flex-col justify-between gap-4 cursor-pointer transition-all hover:-translate-y-0.5 group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="w-9 h-9 rounded-xs inline-flex items-center justify-center"
                      style={{
                        backgroundColor: "var(--sage-light)",
                        color: "var(--sage)",
                        border: "1px solid var(--paper-ruled)",
                      }}
                    >
                      <FolderOpen className="w-4.5 h-4.5" />
                    </span>
                    <span
                      className="font-mono-code text-xs font-semibold px-2 py-0.5 rounded-xs"
                      style={{
                        backgroundColor: "var(--paper-darker)",
                        color: "var(--ink-soft)",
                      }}
                    >
                      {folder.level}L · {folder.totalFiles} file
                      {folder.totalFiles !== 1 ? "s" : ""}
                    </span>
                  </div>

                  <div>
                    <div className="font-serif-editorial text-xl font-semibold">
                      {folder.course}
                    </div>
                    <div
                      className="text-xs line-clamp-1 mt-0.5"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {getCourseSubtitle(folder.course)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-1.5 font-mono-code text-[10px]">
                    {folder.pqCount > 0 && (
                      <span
                        className="px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor: "var(--amber-light)",
                          color: "var(--amber)",
                        }}
                      >
                        {folder.pqCount} PQ{folder.pqCount !== 1 ? "s" : ""}
                      </span>
                    )}
                    {folder.notesCount > 0 && (
                      <span
                        className="px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor: "var(--sage-light)",
                          color: "var(--sage)",
                        }}
                      >
                        {folder.notesCount} Note{folder.notesCount !== 1 ? "s" : ""}
                      </span>
                    )}
                    {folder.textbookCount > 0 && (
                      <span
                        className="px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor: "var(--paper-darker)",
                          color: "var(--ink-soft)",
                        }}
                      >
                        {folder.textbookCount} Book{folder.textbookCount !== 1 ? "s" : ""}
                      </span>
                    )}
                  </div>

                  <div
                    className="pt-2.5 flex items-center justify-between text-xs font-medium"
                    style={{
                      borderTop: "1px solid var(--paper-ruled)",
                      color: "var(--sage)",
                    }}
                  >
                    <span>Open {folder.course} Library</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </div>
              </button>
            ))}
          </div>
        )
      ) : flatFilteredFiles.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-2">
          <FileText className="w-8 h-8 mx-auto" style={{ color: "var(--ink-faint)" }} />
          <h3 className="font-serif-editorial text-lg font-semibold">
            {mode === "mine"
              ? "You have not uploaded any files yet"
              : "No matching files found"}
          </h3>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {flatFilteredFiles.map((m) => {
            const badge = getMaterialFormatBadge(m);
            return (
              <div
                key={m.id}
                className="surface-card p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs"
                      style={{
                        backgroundColor: "var(--sage-light)",
                        color: "var(--sage)",
                      }}
                    >
                      {m.course} · {badge}
                    </span>
                    <span
                      className="font-mono-code text-[11px]"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {m.fileSize ? formatBytes(m.fileSize) : ""}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => openFilePreview(m)}
                    className="font-semibold text-sm text-left hover:underline line-clamp-2 cursor-pointer"
                  >
                    {m.title}
                  </button>
                  <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                    {m.type} · {m.level}L
                  </div>
                </div>
                <div
                  className="flex items-center gap-2 pt-2.5"
                  style={{ borderTop: "1px solid var(--paper-ruled)" }}
                >
                  <button
                    type="button"
                    onClick={() => openFilePreview(m)}
                    className="btn-ink text-xs py-1.5 flex-1 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" /> Read Inline
                  </button>
                  <a
                    href={getMaterialDownloadUrl(m.id)}
                    className="btn-outline text-xs py-1.5 px-2.5"
                    title="Download"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setManageItem(m)}
                      className="btn-outline text-xs py-1.5 px-2.5 cursor-pointer"
                      title="Restrict access, move to pending, or delete"
                      style={{ color: "var(--amber)" }}
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </button>
                  )}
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
      <MaterialManageModal
        material={manageItem}
        onClose={() => setManageItem(null)}
        onUpdated={handleMaterialUpdated}
        onDeleted={handleMaterialDeleted}
      />
    </div>
  );
}

export default function MaterialsPage() {
  return (
    <Suspense
      fallback={
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="surface-card p-5 h-36 animate-pulse" />
          ))}
        </div>
      }
    >
      <MaterialsLibraryContent />
    </Suspense>
  );
}
