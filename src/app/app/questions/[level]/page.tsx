"use client";

import React, { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Bookmark, Eye, EyeOff, Lock } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { extractMCQ } from "@/lib/mcq";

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
}

export default function LevelQuestionsPage() {
  const params = useParams<{ level: string }>();
  const searchParams = useSearchParams();
  const level = String(params.level || "100");
  const initialCourse = searchParams.get("course") || "";

  const { canAccessLevel } = useScholarProfile();
  const { showToast } = useToast();

  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [bookmarks, setBookmarks] = useState<Set<number>>(new Set());
  const [courseFilter, setCourseFilter] = useState(initialCourse);
  const [typeFilter, setTypeFilter] = useState("");
  const [studyMode, setStudyMode] = useState(false);
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setForbidden(false);
    Promise.all([
      fetch(`/api/questions?level=${encodeURIComponent(level)}`),
      fetch("/api/bookmarks"),
    ])
      .then(async ([qRes, bRes]) => {
        if (!active) return;
        if (qRes.status === 403) {
          setForbidden(true);
          return;
        }
        const qJson = qRes.ok ? await qRes.json() : { data: [] };
        const bJson = bRes.ok ? await bRes.json() : { ids: [] };
        setQuestions(qJson.data || []);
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
    });
    if (res.ok) {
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

  const courses = Array.from(new Set(questions.map((q) => q.course))).sort();
  const filtered = questions.filter((q) => {
    if (courseFilter && q.course !== courseFilter) return false;
    if (typeFilter && q.type !== typeFilter) return false;
    if (bookmarkedOnly && !bookmarks.has(q.id)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/app" className="inline-flex items-center gap-1.5 text-xs mb-3" style={{ color: "var(--ink-muted)" }}>
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </Link>
        <h1 className="font-serif-editorial text-3xl font-semibold">{level} Level Past Questions</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          {filtered.length} question{filtered.length !== 1 ? "s" : ""} available
        </p>
      </div>

      {/* Filters */}
      <div className="surface-card p-4 flex flex-wrap items-center gap-3">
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

        <select
          className="field-input w-44"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
        >
          <option value="">All Types</option>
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
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="surface-card p-6 h-32 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <h3 className="font-serif-editorial text-lg font-semibold mb-1">No matching questions</h3>
          <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
            Try adjusting your filters or contribute a new question.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((q) => {
            const mcq = extractMCQ(q.answer);
            const showAns = !studyMode || revealed.has(q.id);
            const isBm = bookmarks.has(q.id);
            return (
              <article key={q.id} className="surface-card p-5">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-code text-xs font-semibold px-2 py-0.5 rounded-xs" style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}>
                      {q.code || q.course}
                    </span>
                    <span className="font-mono-code text-xs px-2 py-0.5 rounded-xs surface-inset">
                      {q.type}
                    </span>
                    {q.year && (
                      <span className="font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
                        {q.year}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(q.id)}
                    className="p-1.5 rounded-xs border cursor-pointer"
                    style={{
                      borderColor: isBm ? "var(--amber)" : "var(--paper-ruled)",
                      color: isBm ? "var(--amber)" : "var(--ink-muted)",
                    }}
                    title="Bookmark question"
                  >
                    <Bookmark className="w-4 h-4" fill={isBm ? "currentColor" : "none"} />
                  </button>
                </div>

                <p className="text-base leading-relaxed mb-4">{q.question}</p>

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
                    {showAns ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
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
                          {(["A", "B", "C", "D"] as const).map((letter) => (
                            <div
                              key={letter}
                              className="p-2 rounded-xs text-xs flex items-center gap-2"
                              style={{
                                backgroundColor:
                                  mcq.correct === letter ? "var(--sage-light)" : "var(--paper-bright)",
                                border: `1px solid ${mcq.correct === letter ? "var(--sage)" : "var(--paper-ruled)"}`,
                              }}
                            >
                              <strong className="font-mono-code">{letter}.</strong>
                              <span>{mcq.options[letter]}</span>
                            </div>
                          ))}
                        </div>
                        <div className="text-xs font-semibold pt-1" style={{ color: "var(--sage)" }}>
                          ✓ Correct Answer: {mcq.correct}
                        </div>
                      </>
                    ) : (
                      <div className="whitespace-pre-line">{q.answer || "Solution not provided yet."}</div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
