"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Download, ExternalLink, PlusCircle } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";

interface MaterialItem {
  id: number;
  level: string;
  course: string;
  code: string;
  title: string;
  type: string;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  createdAt: string;
}

function formatSize(bytes: number) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export default function MaterialsPage() {
  const { profile, isAdmin } = useScholarProfile();
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [courseFilter, setCourseFilter] = useState("");
  const [tab, setTab] = useState<"pq" | "other">("pq");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/materials")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => setMaterials(j.data || []))
      .finally(() => setLoading(false));
  }, [profile?.level]);

  const courses = Array.from(new Set(materials.map((m) => m.course))).sort();
  const filtered = materials.filter((m) => {
    if (courseFilter && m.course !== courseFilter) return false;
    return tab === "pq" ? m.type === "Past Question PDF" : m.type !== "Past Question PDF";
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-editorial text-3xl font-semibold">Materials Library</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            {isAdmin ? "All levels (Admin)" : `${profile?.level || "100"} Level`} past question PDFs, lecture notes, and study guides.
          </p>
        </div>
        <Link href="/app/contribute" className="btn-ink">
          <PlusCircle className="w-4 h-4" /> Upload Material
        </Link>
      </div>

      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("pq")}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-xs cursor-pointer"
            style={{
              backgroundColor: tab === "pq" ? "var(--ink)" : "var(--paper)",
              color: tab === "pq" ? "var(--paper)" : "var(--ink)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            Past Question PDFs
          </button>
          <button
            type="button"
            onClick={() => setTab("other")}
            className="px-3.5 py-1.5 text-xs font-semibold rounded-xs cursor-pointer"
            style={{
              backgroundColor: tab === "other" ? "var(--ink)" : "var(--paper)",
              color: tab === "other" ? "var(--paper)" : "var(--ink)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            Lecture Notes &amp; Books
          </button>
        </div>

        <select
          className="field-input max-w-xs"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card p-5 h-36 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <FileText className="w-8 h-8 mx-auto mb-2" style={{ color: "var(--ink-faint)" }} />
          <h3 className="font-serif-editorial text-lg font-semibold">No materials uploaded yet</h3>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Share lecture notes or past question PDFs from the Contribute page.
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((m) => (
            <div key={m.id} className="surface-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="font-mono-code text-[11px] px-2 py-0.5 rounded-xs" style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}>
                    {m.level}L
                  </span>
                  <span className="font-mono-code text-[11px]" style={{ color: "var(--ink-muted)" }}>
                    {m.type}
                  </span>
                </div>
                <div className="font-semibold text-base line-clamp-2">{m.title}</div>
                <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
                  {m.course} {m.code ? `(${m.code})` : ""} {m.fileSize ? `· ${formatSize(m.fileSize)}` : ""}
                </div>
              </div>
              <div className="flex gap-2 pt-3" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
                <a href={m.fileUrl} target="_blank" rel="noopener noreferrer" className="btn-ink text-xs py-1.5 flex-1">
                  <ExternalLink className="w-3.5 h-3.5" /> View
                </a>
                <a href={m.fileUrl} download={m.fileName || "download"} className="btn-outline text-xs py-1.5">
                  <Download className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
