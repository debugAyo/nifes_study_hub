"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Clock,
  FileText,
  ArrowRight,
  PlusCircle,
  Download,
  Eye,
  Send,
} from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { formatBytes } from "@/lib/materials-validation";
import {
  getMaterialDownloadUrl,
  getMaterialFormatBadge,
  MaterialPreviewModal,
  type PreviewableMaterial,
} from "@/components/MaterialPreviewModal";

interface QuestionRow {
  id: number;
  level: string;
  course: string;
  code: string;
  year: string;
  type: string;
  status?: string;
  userId?: string | null;
}

interface MaterialRow extends PreviewableMaterial {
  fileUrl: string;
}

interface QuizSessionRow {
  id: number;
  level: string;
  course: string;
  score: number;
  total: number;
  createdAt: string;
}

export default function DashboardPage() {
  const { profile, isAdmin } = useScholarProfile();
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [sessions, setSessions] = useState<QuizSessionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<MaterialRow | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/questions")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/materials")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/quiz-sessions")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
    ])
      .then(([qRes, mRes, sRes]) => {
        if (!active) return;
        setQuestions(qRes.data || []);
        setMaterials(mRes.data || []);
        setSessions(sRes.data || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.level]);

  const activeLevel = profile?.level || "100";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  // Index courses across BOTH past questions AND uploaded study materials
  const courseMap = new Map<
    string,
    {
      course: string;
      code: string;
      level: string;
      questionCount: number;
      materialCount: number;
    }
  >();

  questions.forEach((q) => {
    const cleanCourse = q.course.trim();
    const key = `${q.level}|${cleanCourse.toLowerCase()}`;
    const curr = courseMap.get(key) || {
      course: cleanCourse,
      code: q.code || "",
      level: q.level,
      questionCount: 0,
      materialCount: 0,
    };
    curr.questionCount += 1;
    if (!curr.code && q.code) curr.code = q.code;
    courseMap.set(key, curr);
  });

  materials.forEach((m) => {
    const cleanCourse = m.course.trim();
    const key = `${m.level}|${cleanCourse.toLowerCase()}`;
    const curr = courseMap.get(key) || {
      course: cleanCourse,
      code: m.code || "",
      level: m.level,
      questionCount: 0,
      materialCount: 0,
    };
    curr.materialCount += 1;
    if (!curr.code && m.code) curr.code = m.code;
    courseMap.set(key, curr);
  });

  const courses = Array.from(courseMap.values()).sort((a, b) =>
    a.course.localeCompare(b.course)
  );

  // Personal sent contributions count (Questions + Uploaded Files)
  const mySentQuestions = profile?.clerkId
    ? questions.filter((q) => q.userId === profile.clerkId)
    : [];
  const mySentMaterials = profile?.clerkId
    ? materials.filter((m) => m.userId === profile.clerkId)
    : [];
  const myTotalSent = mySentQuestions.length + mySentMaterials.length;
  const myPendingSent =
    mySentQuestions.filter((q) => q.status === "pending").length +
    mySentMaterials.filter((m) => m.status === "pending").length;

  const mySentHref =
    mySentMaterials.length > 0
      ? "/app/materials?filter=mine"
      : mySentQuestions.length > 0
      ? "/app/profile#contributions"
      : "/app/contribute";

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p
            className="font-mono-code text-xs uppercase tracking-wider mb-1"
            style={{ color: "var(--sage)" }}
          >
            {greeting} ·{" "}
            {isAdmin
              ? "All Levels Workspace"
              : `${activeLevel} Level Workspace`}
          </p>
          <h1 className="font-serif-editorial text-3xl md:text-4xl font-semibold">
            Your Study Hub
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Past questions, uploaded study files, and timed CBT practice tailored to your academic level.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/materials" className="btn-outline">
            <FileText className="w-4 h-4" /> Files Library
          </Link>
          <Link href="/app/cbt" className="btn-sage">
            <Clock className="w-4 h-4" /> Launch CBT Exam
          </Link>
          <Link href="/app/contribute" className="btn-ink">
            <PlusCircle className="w-4 h-4" /> Contribute
          </Link>
        </div>
      </div>

      {/* Clickable KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Link
          href={`/app/questions/${activeLevel}?tab=questions`}
          className="surface-card p-5 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-current group"
          style={{ borderColor: "var(--paper-ruled)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Accessible Questions
            </span>
            <ArrowRight
              className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 shrink-0"
              style={{ color: "var(--sage)" }}
            />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : questions.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {isAdmin ? "Across all levels" : `In ${activeLevel} Level`}
          </div>
        </Link>

        <a
          href={courses.length > 0 ? "#browse-courses" : "/app/contribute"}
          className="surface-card p-5 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-current group"
          style={{ borderColor: "var(--paper-ruled)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Courses Indexed
            </span>
            <ArrowRight
              className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 shrink-0"
              style={{ color: "var(--sage)" }}
            />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : courses.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {courses.length > 0 ? "Browse active subjects" : "Add first subject"}
          </div>
        </a>

        <Link
          href="/app/materials"
          className="surface-card p-5 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-current group"
          style={{ borderColor: "var(--paper-ruled)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Study Materials
            </span>
            <ArrowRight
              className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 shrink-0"
              style={{ color: "var(--sage)" }}
            />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : materials.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--sage)" }}>
            Open Files Library
          </div>
        </Link>

        <Link
          href={mySentHref}
          className="surface-card p-5 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-current group"
          style={{ borderColor: "var(--paper-ruled)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              My Sent Items
            </span>
            <Send
              className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 shrink-0"
              style={{ color: "var(--sage)" }}
            />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : myTotalSent}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {loading
              ? "Checking…"
              : myTotalSent === 0
              ? "Send a file or question"
              : `${mySentMaterials.length} File${
                  mySentMaterials.length !== 1 ? "s" : ""
                } · ${mySentQuestions.length} PQ${
                  mySentQuestions.length !== 1 ? "s" : ""
                }${myPendingSent > 0 ? ` (${myPendingSent} pending)` : ""}`}
          </div>
        </Link>

        <Link
          href={sessions.length > 0 ? "#recent-cbt" : "/app/cbt"}
          className="surface-card p-5 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:border-current group col-span-2 sm:col-span-1"
          style={{ borderColor: "var(--paper-ruled)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              CBT Attempts
            </span>
            <ArrowRight
              className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 shrink-0"
              style={{ color: "var(--sage)" }}
            />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : sessions.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {sessions.length > 0 ? "View recorded scores" : "Start practice test"}
          </div>
        </Link>
      </div>

      {/* Uploaded Files Library Quick Shelf */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold">
              Uploaded Files Library
            </h2>
            <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
              Preview or download past question PDFs, lecture notes, and study handouts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {mySentMaterials.length > 0 && (
              <Link
                href="/app/materials?filter=mine"
                className="btn-outline text-xs py-1.5"
              >
                My Uploads ({mySentMaterials.length})
              </Link>
            )}
            <Link href="/app/materials" className="btn-outline text-xs py-1.5">
              Open Full Library <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card p-5 h-32 animate-pulse" />
            ))}
          </div>
        ) : materials.length === 0 ? (
          <div className="surface-card p-7 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <FileText
                className="w-7 h-7 shrink-0"
                style={{ color: activeLevel !== "100" ? "var(--amber)" : "var(--ink-faint)" }}
              />
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-serif-editorial text-lg font-semibold">
                    {activeLevel !== "100"
                      ? `${activeLevel} Level Course Packs — Coming Soon`
                      : `No study files uploaded for ${activeLevel} Level yet`}
                  </h3>
                  {activeLevel !== "100" && (
                    <span
                      className="font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded-xs"
                      style={{
                        backgroundColor: "var(--amber-light)",
                        color: "var(--amber)",
                      }}
                    >
                      Coming Soon
                    </span>
                  )}
                </div>
                <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                  {activeLevel !== "100"
                    ? "100 Level First Semester launched first. Upper-level departmental packs are rolling out next — you can already upload PDFs early to help build your level's archive."
                    : "Upload a compiled past-question PDF or lecture note to populate the library."}
                </p>
              </div>
            </div>
            <Link href="/app/contribute" className="btn-ink text-xs">
              {activeLevel !== "100" ? "Contribute Early" : "Upload First File"}
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {materials.slice(0, 6).map((m) => {
              const badge = getMaterialFormatBadge(m);
              const isMine = Boolean(profile?.clerkId && m.userId === profile.clerkId);
              return (
                <div
                  key={m.id}
                  className="surface-card p-4 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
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
                        {isMine && (
                          <span
                            className="font-mono-code text-[10px] px-1.5 py-0.5 rounded-xs"
                            style={{
                              backgroundColor:
                                m.status === "pending"
                                  ? "var(--amber-light)"
                                  : "var(--paper-darker)",
                              color:
                                m.status === "pending"
                                  ? "var(--amber)"
                                  : "var(--ink-soft)",
                            }}
                          >
                            {m.status === "pending" ? "Pending" : "Sent by you"}
                          </span>
                        )}
                      </div>
                      {m.fileSize ? (
                        <span
                          className="font-mono-code text-[11px]"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {formatBytes(m.fileSize)}
                        </span>
                      ) : null}
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => setPreviewItem(m)}
                        className="font-semibold text-sm text-left hover:underline line-clamp-2 cursor-pointer"
                      >
                        {m.title}
                      </button>
                      <div
                        className="font-mono-code text-xs mt-0.5 truncate"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {m.course}
                        {m.code && m.code !== m.course ? ` (${m.code})` : ""} · {m.type}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2.5" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
                    <button
                      type="button"
                      onClick={() => setPreviewItem(m)}
                      className="btn-ink text-xs py-1.5 flex-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Open File
                    </button>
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
      </section>

      {/* Browse by Course (Questions + Uploaded Files) */}
      <section id="browse-courses" className="scroll-mt-20">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold">
              Browse by Course
            </h2>
            <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
              Select a course to view its uploaded study files and past questions.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card p-5 h-32 animate-pulse" />
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="surface-card p-8 text-center">
            <BookOpen
              className="w-8 h-8 mx-auto mb-3"
              style={{ color: activeLevel !== "100" ? "var(--amber)" : "var(--ink-faint)" }}
            />
            <h3 className="font-serif-editorial text-lg font-semibold mb-1">
              {activeLevel !== "100"
                ? `${activeLevel} Level Subject Archive Coming Soon`
                : `No ${activeLevel} Level courses indexed yet`}
            </h3>
            <p className="text-sm mb-4 max-w-lg mx-auto" style={{ color: "var(--ink-muted)" }}>
              {activeLevel !== "100"
                ? "We are kicking off with 100 Level First Semester and rolling out 200L–500L departmental archives next. Have past questions or PDFs for your courses? Share them early below."
                : "Contribute past questions or course PDFs to start building your level's archive."}
            </p>
            <Link href="/app/contribute" className="btn-ink">
              Contribute First Item
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((c) => {
              const defaultTab =
                c.questionCount === 0 && c.materialCount > 0 ? "files" : "all";
              return (
                <Link
                  key={`${c.level}-${c.course}`}
                  href={`/app/questions/${c.level}?course=${encodeURIComponent(
                    c.course
                  )}&tab=${defaultTab}`}
                  className="surface-card p-5 hover:border-current transition-colors flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-mono-code text-xs px-2 py-0.5 rounded-xs font-semibold"
                      style={{
                        backgroundColor: "var(--sage-light)",
                        color: "var(--sage)",
                      }}
                    >
                      {c.level}L
                    </span>
                    <span
                      className="font-mono-code text-xs"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {c.materialCount} File{c.materialCount !== 1 ? "s" : ""} ·{" "}
                      {c.questionCount} PQ{c.questionCount !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <div>
                    <div className="font-semibold text-base">{c.course}</div>
                    {c.code && c.code !== c.course && (
                      <div
                        className="font-mono-code text-xs mt-0.5"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {c.code}
                      </div>
                    )}
                  </div>
                  <div
                    className="text-xs font-medium inline-flex items-center gap-1"
                    style={{ color: "var(--sage)" }}
                  >
                    Open Course Library <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Quiz History */}
      {sessions.length > 0 && (
        <section id="recent-cbt" className="surface-card p-6 scroll-mt-20">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-serif-editorial text-xl font-semibold">
              Recent CBT Attempts
            </h2>
            <Link
              href="/app/cbt"
              className="text-xs font-mono-code"
              style={{ color: "var(--sage)" }}
            >
              Start new CBT →
            </Link>
          </div>
          <div className="space-y-2.5">
            {sessions.slice(0, 5).map((s) => {
              const pct = Math.round((s.score / Math.max(1, s.total)) * 100);
              return (
                <div
                  key={s.id}
                  className="surface-inset p-3.5 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-semibold text-sm">
                      {s.course} ({s.level}L)
                    </div>
                    <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                      {new Date(s.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right font-mono-code">
                    <div
                      className="text-sm font-bold"
                      style={{
                        color:
                          pct >= 70
                            ? "var(--sage)"
                            : pct >= 50
                            ? "var(--amber)"
                            : "var(--red)",
                      }}
                    >
                      {pct}%
                    </div>
                    <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                      {s.score}/{s.total}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <MaterialPreviewModal
        material={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
