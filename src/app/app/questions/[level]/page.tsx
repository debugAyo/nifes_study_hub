"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  Download,
  Eye,
  EyeOff,
  FileText,
  Lock,
  PlusCircle,
} from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { extractMCQ } from "@/lib/mcq";
import { formatBytes } from "@/lib/materials-validation";
import {
  getMaterialDownloadUrl,
  getMaterialFormatBadge,
  MaterialPreviewModal,
  type PreviewableMaterial,
} from "@/components/MaterialPreviewModal";

interface QuestionItem {
  id: number;
  level: string;
  course: string;
  code: string;
  year: string;
  topic: string;
  type: string;
  question: string;
  answer: string;
  status?: string;
  userId?: string | null;
}

interface LevelMaterialItem extends PreviewableMaterial {
  fileUrl: string;
}

type LevelViewTab = "all" | "files" | "questions";

function LevelLibraryContent() {
  const params = useParams<{ level: string }>();
  const searchParams = useSearchParams();
  const level = String(params.level || "100");
  const initialCourse = searchParams.get("course") || "";
  const initialTabParam = searchParams.get("tab");

  const { profile, canAccessLevel } = useScholarProfile();
  const { showToast } = useToast();

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [materials, setMaterials] = useState<LevelMaterialItem[]>([]);
  const [bookmarks, setBookmarks] = useState<Set<number>>(new Set());
  const [viewTab, setViewTab] = useState<LevelViewTab>(
    initialTabParam === "files" || initialTabParam === "questions"
      ? initialTabParam
      : "all"
  );
  const [courseFilter, setCourseFilter] = useState(initialCourse);
  const [typeFilter, setTypeFilter] = useState("");
  const [studyMode, setStudyMode] = useState(false);
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [previewItem, setPreviewItem] = useState<LevelMaterialItem | null>(null);

  useEffect(() => {
    setCourseFilter(initialCourse);
  }, [initialCourse]);

  useEffect(() => {
    if (initialTabParam === "files" || initialTabParam === "questions" || initialTabParam === "all") {
      setViewTab(initialTabParam);
    }
  }, [initialTabParam]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setForbidden(false);

    Promise.all([
      fetch(`/api/questions?level=${encodeURIComponent(level)}`).catch(() => null),
      fetch("/api/materials").catch(() => null),
      fetch("/api/bookmarks").catch(() => null),
    ])
      .then(async ([qRes, mRes, bRes]) => {
        if (!active) return;
        if (qRes && qRes.status === 403) {
          setForbidden(true);
          return;
        }
        const qJson = qRes && qRes.ok ? await qRes.json().catch(() => ({ data: [] })) : { data: [] };
        const mJson = mRes && mRes.ok ? await mRes.json().catch(() => ({ data: [] })) : { data: [] };
        const bJson = bRes && bRes.ok ? await bRes.json().catch(() => ({ ids: [] })) : { ids: [] };

        const lvlMaterials = ((mJson.data || []) as LevelMaterialItem[]).filter(
          (m) => String(m.level) === level
        );

        setQuestions(qJson.data || []);
        setMaterials(lvlMaterials);
        setBookmarks(new Set(bJson.ids || []));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [level]);

  const toggleBookmark = async (questionId: number) => {
    const res = await fetch("/api/bookmarks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId }),
    }).catch(() => null);
    if (res && res.ok) {
      const json = await res.json();
      setBookmarks((prev) => {
        const next = new Set(prev);
        if (json.bookmarked) next.add(questionId);
        else next.delete(questionId);
        return next;
      });
    } else {
      showToast("error", "Could not update bookmark.");
    }
  };

  if (forbidden || !canAccessLevel(level)) {
    return (
      <div className="surface-card p-10 text-center max-w-lg mx-auto mt-10">
        <Lock className="w-10 h-10 mx-auto mb-3" style={{ color: "var(--amber)" }} />
        <h1 className="font-serif-editorial text-2xl font-semibold mb-2">
          {level} Level Archive Locked
        </h1>
        <p className="text-sm mb-6" style={{ color: "var(--ink-soft)" }}>
          Accessing another academic level requires Admin approval. Submit a Level Upgrade Request from your Scholar
          Profile to unlock this archive.
        </p>
        <div className="flex justify-center gap-3">
          <Link href="/app/profile" className="btn-ink">
            Request Level Upgrade
          </Link>
          <Link href="/app" className="btn-outline">
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const courses = Array.from(
    new Set([
      ...questions.map((q) => q.course.trim()),
      ...materials.map((m) => m.course.trim()),
    ].filter(Boolean))
  ).sort();

  const filteredMaterials = materials.filter((m) => {
    if (courseFilter && m.course.trim() !== courseFilter) return false;
    return true;
  });

  const filteredQuestions = questions.filter((q) => {
    if (courseFilter && q.course.trim() !== courseFilter) return false;
    if (typeFilter && q.type !== typeFilter) return false;
    if (bookmarkedOnly && !bookmarks.has(q.id)) return false;
    return true;
  });

  const showFilesSection = viewTab === "all" || viewTab === "files";
  const showQuestionsSection = viewTab === "all" || viewTab === "questions";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 text-xs mb-3"
            style={{ color: "var(--ink-muted)" }}
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
          </Link>
          <h1 className="font-serif-editorial text-3xl font-semibold">
            {level} Level Library
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            {loading
              ? "Loading level resources…"
              : `${filteredMaterials.length} study file${
                  filteredMaterials.length !== 1 ? "s" : ""
                } · ${filteredQuestions.length} past question${
                  filteredQuestions.length !== 1 ? "s" : ""
                }`}
          </p>
        </div>
        <Link href="/app/contribute" className="btn-ink text-xs">
          <PlusCircle className="w-3.5 h-3.5" /> Add File or Question
        </Link>
      </div>

      {/* Unified Tabs + Filters */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: "all" as const,
                label: "All Resources",
                count: filteredMaterials.length + filteredQuestions.length,
              },
              {
                id: "files" as const,
                label: "Uploaded Files",
                count: filteredMaterials.length,
              },
              {
                id: "questions" as const,
                label: "Past Questions",
                count: filteredQuestions.length,
              },
            ]
          ).map((t) => {
            const active = viewTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setViewTab(t.id)}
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

        <div className="flex flex-wrap items-center gap-3">
          <select
            className="field-input max-w-xs"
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

          {showQuestionsSection && (
            <>
              <select
                className="field-input w-44"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="">All Question Types</option>
                <option value="MCQ">MCQ</option>
                <option value="Theory">Theory</option>
                <option value="Calculation">Calculation</option>
                <option value="Essay">Essay</option>
              </select>

              <label className="inline-flex items-center gap-2 text-sm cursor-pointer ml-auto">
                <input
                  type="checkbox"
                  checked={studyMode}
                  onChange={(e) => {
                    setStudyMode(e.target.checked);
                    setRevealed(new Set());
                  }}
                />
                Study Mode (Hide Answers)
              </label>

              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookmarkedOnly}
                  onChange={(e) => setBookmarkedOnly(e.target.checked)}
                />
                Bookmarked
              </label>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card p-6 h-32 animate-pulse" />
          ))}
        </div>
      ) : level !== "100" &&
        materials.length === 0 &&
        questions.length === 0 ? (
        <div className="surface-card p-10 text-center max-w-2xl mx-auto space-y-4">
          <span
            className="font-mono-code text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-xs inline-block"
            style={{
              backgroundColor: "var(--amber-light)",
              color: "var(--amber)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            Coming Soon
          </span>
          <h2 className="font-serif-editorial text-2xl md:text-3xl font-semibold">
            {level} Level Archive Is Rolling Out Soon
          </h2>
          <p className="text-sm leading-relaxed max-w-lg mx-auto" style={{ color: "var(--ink-soft)" }}>
            We are launching first with the complete <strong>100 Level First Semester</strong> study archive while
            compiling verified past questions and lecture PDFs for 200L through 500L across departments.
          </p>
          <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
            Have clean {level} Level past-question PDFs or handouts? Contribute them early so your department goes live faster.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/app/contribute" className="btn-ink">
              <PlusCircle className="w-4 h-4" /> Contribute {level}L Material
            </Link>
            <Link href="/app" className="btn-outline">
              Back to Dashboard
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Uploaded Files Section */}
          {showFilesSection && (viewTab === "files" || filteredMaterials.length > 0) && (
            <section className="space-y-3">
              {viewTab === "all" && (
                <div className="flex items-center justify-between">
                  <h2 className="font-serif-editorial text-xl font-semibold">
                    Uploaded Study Files ({filteredMaterials.length})
                  </h2>
                  <Link
                    href="/app/materials"
                    className="font-mono-code text-xs"
                    style={{ color: "var(--sage)" }}
                  >
                    Full Files Library →
                  </Link>
                </div>
              )}

              {filteredMaterials.length === 0 ? (
                <div className="surface-card p-8 text-center space-y-2">
                  <FileText
                    className="w-7 h-7 mx-auto"
                    style={{ color: "var(--ink-faint)" }}
                  />
                  <h3 className="font-serif-editorial text-lg font-semibold">
                    No {level} Level files found
                  </h3>
                  <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                    Upload a past-question PDF or lecture note to add it here.
                  </p>
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredMaterials.map((m) => {
                    const badge = getMaterialFormatBadge(m);
                    const isMine = Boolean(
                      profile?.clerkId && m.userId === profile.clerkId
                    );
                    return (
                      <div
                        key={m.id}
                        className="surface-card p-4 flex flex-col justify-between gap-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs"
                              style={{
                                backgroundColor: "var(--sage-light)",
                                color: "var(--sage)",
                              }}
                            >
                              {badge} · {m.type}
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
                          <div>
                            <button
                              type="button"
                              onClick={() => setPreviewItem(m)}
                              className="font-semibold text-sm text-left hover:underline line-clamp-2 cursor-pointer"
                            >
                              {m.title}
                            </button>
                            <div
                              className="font-mono-code text-xs mt-0.5"
                              style={{ color: "var(--ink-muted)" }}
                            >
                              {m.course}
                              {m.code && m.code !== m.course ? ` (${m.code})` : ""}
                              {m.fileSize ? ` · ${formatBytes(m.fileSize)}` : ""}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-2 pt-2.5"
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
          )}

          {/* Past Questions Section */}
          {showQuestionsSection &&
            (viewTab === "questions" ||
              filteredQuestions.length > 0 ||
              filteredMaterials.length === 0) && (
              <section className="space-y-3">
                {viewTab === "all" && filteredMaterials.length > 0 && (
                  <h2 className="font-serif-editorial text-xl font-semibold">
                    Past Questions ({filteredQuestions.length})
                  </h2>
                )}

                {filteredQuestions.length === 0 ? (
                  <div className="surface-card p-10 text-center space-y-2">
                    <h3 className="font-serif-editorial text-lg font-semibold">
                      No matching {level} Level questions yet
                    </h3>
                    <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
                      {filteredMaterials.length > 0
                        ? "Study the uploaded files above, or add individual past questions for CBT practice."
                        : "Try adjusting your filters or contribute a new question or PDF."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredQuestions.map((q) => {
                      const mcq = extractMCQ(q.answer);
                      const showAns = !studyMode || revealed.has(q.id);
                      const isBm = bookmarks.has(q.id);
                      return (
                        <article key={q.id} className="surface-card p-5">
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="font-mono-code text-xs font-semibold px-2 py-0.5 rounded-xs"
                                style={{
                                  backgroundColor: "var(--sage-light)",
                                  color: "var(--sage)",
                                }}
                              >
                                {q.code || q.course}
                              </span>
                              <span className="font-mono-code text-xs px-2 py-0.5 rounded-xs surface-inset">
                                {q.type}
                              </span>
                              {q.year && (
                                <span
                                  className="font-mono-code text-xs"
                                  style={{ color: "var(--ink-muted)" }}
                                >
                                  {q.year}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleBookmark(q.id)}
                              className="p-1.5 rounded-xs border cursor-pointer"
                              style={{
                                borderColor: isBm
                                  ? "var(--amber)"
                                  : "var(--paper-ruled)",
                                color: isBm ? "var(--amber)" : "var(--ink-muted)",
                              }}
                              title="Bookmark question"
                            >
                              <Bookmark
                                className="w-4 h-4"
                                fill={isBm ? "currentColor" : "none"}
                              />
                            </button>
                          </div>

                          <p className="text-base leading-relaxed mb-4">
                            {q.question}
                          </p>

                          {studyMode && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealed((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(q.id)) next.delete(q.id);
                                  else next.add(q.id);
                                  return next;
                                })
                              }
                              className="btn-outline text-xs py-1.5 mb-3"
                            >
                              {showAns ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                              {showAns ? "Hide Solution" : "Reveal Solution"}
                            </button>
                          )}

                          {showAns && (
                            <div
                              className="p-4 rounded-xs text-sm space-y-2"
                              style={{
                                backgroundColor: "var(--paper)",
                                borderLeft: "3px solid var(--sage)",
                              }}
                            >
                              {mcq ? (
                                <>
                                  <div className="grid sm:grid-cols-2 gap-2">
                                    {(["A", "B", "C", "D"] as const).map(
                                      (letter) => (
                                        <div
                                          key={letter}
                                          className="p-2 rounded-xs text-xs flex items-center gap-2"
                                          style={{
                                            backgroundColor:
                                              mcq.correct === letter
                                                ? "var(--sage-light)"
                                                : "var(--paper-bright)",
                                            border: `1px solid ${
                                              mcq.correct === letter
                                                ? "var(--sage)"
                                                : "var(--paper-ruled)"
                                            }`,
                                          }}
                                        >
                                          <strong className="font-mono-code">
                                            {letter}.
                                          </strong>
                                          <span>{mcq.options[letter]}</span>
                                        </div>
                                      )
                                    )}
                                  </div>
                                  <div
                                    className="text-xs font-semibold pt-1"
                                    style={{ color: "var(--sage)" }}
                                  >
                                    Correct Answer: {mcq.correct}
                                  </div>
                                </>
                              ) : (
                                <div className="whitespace-pre-line">
                                  {q.answer || "Solution not provided yet."}
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
        </div>
      )}

      <MaterialPreviewModal
        material={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}

export default function LevelQuestionsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="surface-card p-6 h-24 animate-pulse" />
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card p-6 h-32 animate-pulse" />
            ))}
          </div>
        </div>
      }
    >
      <LevelLibraryContent />
    </Suspense>
  );
}
