"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Calculator,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  FolderOpen,
  Play,
  RotateCcw,
  X,
  XCircle,
} from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { extractMCQ } from "@/lib/mcq";
import { getCourseSubtitle, recordStudyActivity } from "@/lib/study-activity";

interface QRow {
  id: number;
  level: string;
  course: string;
  type: string;
  question: string;
  answer: string;
}

interface SessionSummary {
  id: number;
  course: string;
  level: string;
  score: number;
  total: number;
  createdAt: string;
}

interface SavedExamState {
  quizQs: QRow[];
  idx: number;
  answers: (string | null)[];
  flagged: boolean[];
  timeLeft: number;
  durationMins: number;
  mode: "exam" | "practice";
  level: string;
  course: string;
  startedAtMs: number;
}

const ACTIVE_EXAM_KEY = "nifes_cbt_active_session_v2";

function getGradeLabel(pct: number): { grade: string; remark: string; color: string } {
  if (pct >= 70) return { grade: "A", remark: "Excellent — First-Class exam readiness.", color: "var(--sage)" };
  if (pct >= 60) return { grade: "B", remark: "Very good — keep polishing your weak topics.", color: "var(--sage)" };
  if (pct >= 50) return { grade: "C", remark: "Solid pass — review missed questions below.", color: "var(--amber)" };
  if (pct >= 45) return { grade: "D", remark: "Fair attempt — practice the solutions carefully.", color: "var(--amber)" };
  if (pct >= 40) return { grade: "E", remark: "Borderline — retry the missed questions now.", color: "var(--red)" };
  return { grade: "F", remark: "Keep going — study the course notes and retry.", color: "var(--red)" };
}

function QuickCalcDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("");

  if (!open) return null;

  const evaluate = () => {
    try {
      const sanitized = expr
        .replace(/×/g, "*")
        .replace(/÷/g, "/")
        .replace(/\^/g, "**")
        .replace(/π/g, `(${Math.PI})`)
        .replace(/√\(/g, "Math.sqrt(")
        .replace(/\bsin\(/g, "Math.sin((Math.PI/180)*")
        .replace(/\bcos\(/g, "Math.cos((Math.PI/180)*")
        .replace(/\btan\(/g, "Math.tan((Math.PI/180)*")
        .replace(/\bln\(/g, "Math.log(")
        .replace(/\blog\(/g, "Math.log10(");

      if (!/^[0-9+\-*/().,\sMathsqrtincoalgPIE]+$/.test(sanitized)) {
        setResult("Invalid");
        return;
      }
      // eslint-disable-next-line no-new-func
      const val = Function(`"use strict"; return (${sanitized})`)();
      if (typeof val === "number" && Number.isFinite(val)) {
        setResult(Number(val.toPrecision(10)).toString());
      } else {
        setResult("Error");
      }
    } catch {
      setResult("Error");
    }
  };

  const buttons = [
    "7", "8", "9", "÷",
    "4", "5", "6", "×",
    "1", "2", "3", "-",
    "0", ".", "(", "+",
    ")", "^", "π", "√(",
    "sin(", "cos(", "tan(", "log(",
  ];

  return (
    <div
      className="fixed bottom-4 right-4 z-40 w-72 surface-card shadow-2xl overflow-hidden"
      style={{ border: "1.5px solid var(--ink)" }}
    >
      <div
        className="px-3.5 py-2.5 flex items-center justify-between"
        style={{ backgroundColor: "var(--ink)", color: "var(--paper)" }}
      >
        <span className="font-mono-code text-xs font-semibold inline-flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5" /> Quick Calculator (DEG)
        </span>
        <button type="button" onClick={onClose} className="cursor-pointer opacity-80 hover:opacity-100">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3 space-y-2.5">
        <input
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              evaluate();
            }
          }}
          placeholder="e.g. 4*5^2/2"
          className="field-input font-mono-code text-sm py-2"
        />
        {result && (
          <div
            className="font-mono-code text-right text-sm font-bold px-2.5 py-1.5 rounded-xs"
            style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
          >
            = {result}
          </div>
        )}
        <div className="grid grid-cols-4 gap-1.5">
          {buttons.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setExpr((prev) => prev + b)}
              className="py-1.5 font-mono-code text-xs font-semibold rounded-xs cursor-pointer"
              style={{
                backgroundColor: "var(--paper)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {b}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setExpr("");
              setResult("");
            }}
            className="btn-outline text-xs py-1.5"
          >
            Clear
          </button>
          <button type="button" onClick={evaluate} className="btn-ink text-xs py-1.5">
            Calculate
          </button>
        </div>
      </div>
    </div>
  );
}

function CBTPageContent() {
  const searchParams = useSearchParams();
  const initialCourseParam = searchParams.get("course") || "";

  const { profile, isAdmin } = useScholarProfile();
  const { showToast } = useToast();

  const [allQuestions, setAllQuestions] = useState<QRow[]>([]);
  const [recentSessions, setRecentSessions] = useState<SessionSummary[]>([]);
  const [loadingQs, setLoadingQs] = useState(true);

  const [phase, setPhase] = useState<"setup" | "exam" | "results">("setup");
  const [mode, setMode] = useState<"exam" | "practice">("exam");
  const [level, setLevel] = useState("100");
  const [course, setCourse] = useState(initialCourseParam);
  const [count, setCount] = useState("15");
  const [durationMins, setDurationMins] = useState(15);
  const [matric, setMatric] = useState("");

  const [quizQs, setQuizQs] = useState<QRow[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(string | null)[]>([]);
  const [flagged, setFlagged] = useState<boolean[]>([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState(0);
  const [finishedElapsedSec, setFinishedElapsedSec] = useState(0);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<"all" | "correct" | "missed" | "flagged">("all");
  const [revealed, setRevealed] = useState(false);
  const [resumableState, setResumableState] = useState<SavedExamState | null>(null);

  useEffect(() => {
    if (profile?.level && !isAdmin) setLevel(profile.level);
  }, [profile?.level, isAdmin]);

  useEffect(() => {
    if (initialCourseParam) setCourse(initialCourseParam);
  }, [initialCourseParam]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = window.sessionStorage.getItem(ACTIVE_EXAM_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as SavedExamState;
          if (parsed && Array.isArray(parsed.quizQs) && parsed.quizQs.length > 0) {
            setResumableState(parsed);
          }
        }
      } catch {
        // ignore corrupted snapshot
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/questions")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/quiz-sessions")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
    ])
      .then(([qRes, sRes]) => {
        if (!active) return;
        setAllQuestions(qRes.data || []);
        setRecentSessions(sRes.data || []);
      })
      .finally(() => {
        if (active) setLoadingQs(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.level]);

  // Persist active exam snapshot to sessionStorage so refresh never wipes answers
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (phase === "exam" && quizQs.length > 0) {
      const snapshot: SavedExamState = {
        quizQs,
        idx,
        answers,
        flagged,
        timeLeft,
        durationMins,
        mode,
        level,
        course,
        startedAtMs,
      };
      try {
        window.sessionStorage.setItem(ACTIVE_EXAM_KEY, JSON.stringify(snapshot));
      } catch {
        // ignore
      }
    } else if (phase === "results") {
      try {
        window.sessionStorage.removeItem(ACTIVE_EXAM_KEY);
      } catch {
        // ignore
      }
    }
  }, [phase, quizQs, idx, answers, flagged, timeLeft, durationMins, mode, level, course, startedAtMs]);

  const finishExam = useCallback(async () => {
    setShowSubmitModal(false);
    setShowCalc(false);
    const elapsed = startedAtMs > 0 ? Math.max(1, Math.round((Date.now() - startedAtMs) / 1000)) : 0;
    setFinishedElapsedSec(elapsed);
    setPhase("results");

    let score = 0;
    const missed: QRow[] = [];
    quizQs.forEach((q, i) => {
      const parsed = extractMCQ(q.answer);
      if (parsed && parsed.correct && answers[i] === parsed.correct) {
        score += 1;
      } else {
        missed.push(q);
      }
    });

    const resolvedCourse = course || quizQs[0]?.course || "Mixed Courses";
    const resolvedLevel = quizQs[0]?.level || level;

    void recordStudyActivity(profile?.clerkId, {
      kind: "cbt",
      title: `${resolvedCourse} Mock (${score}/${quizQs.length})`,
      course: resolvedCourse,
      level: resolvedLevel,
      badge: `${Math.round((score / Math.max(1, quizQs.length)) * 100)}%`,
    });

    const res = await fetch("/api/quiz-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        matricNumber: matric,
        level: resolvedLevel,
        course: resolvedCourse,
        questionType: mode === "exam" ? "Timed CBT" : "Practice",
        score,
        total: quizQs.length,
        missedData: missed.map((m) => ({ id: m.id, course: m.course, question: m.question })),
      }),
    }).catch(() => null);

    if (res && res.ok) {
      const json = await res.json().catch(() => null);
      if (json?.data) {
        setRecentSessions((prev) => [json.data as SessionSummary, ...prev.slice(0, 9)]);
      }
    }
  }, [answers, course, level, matric, mode, profile?.clerkId, quizQs, startedAtMs]);

  // Countdown timer
  useEffect(() => {
    if (phase !== "exam" || mode !== "exam" || durationMins <= 0) return;
    if (timeLeft <= 0) {
      showToast("error", "Time is up! Submitting your CBT exam.");
      void finishExam();
      return;
    }
    const t = setInterval(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [phase, mode, durationMins, timeLeft, finishExam, showToast]);

  // Keyboard shortcuts during exam: A/B/C/D, ArrowLeft/ArrowRight, F (Flag)
  useEffect(() => {
    if (phase !== "exam") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toUpperCase();
      if (k === "A" || k === "B" || k === "C" || k === "D") {
        setAnswers((prev) => prev.map((v, i) => (i === idx ? k : v)));
      } else if (e.key === "ArrowRight") {
        if (idx < quizQs.length - 1) {
          setIdx((i) => i + 1);
          setRevealed(false);
        }
      } else if (e.key === "ArrowLeft") {
        if (idx > 0) {
          setIdx((i) => i - 1);
          setRevealed(false);
        }
      } else if (k === "F") {
        setFlagged((prev) => prev.map((v, i) => (i === idx ? !v : v)));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [phase, idx, quizQs.length]);

  const levelPool = useMemo(
    () => allQuestions.filter((q) => q.level === level),
    [allQuestions, level]
  );

  const courseCounts = useMemo(() => {
    const map = new Map<string, number>();
    levelPool.forEach((q) => {
      const k = q.course.trim();
      map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [levelPool]);

  const launchWithQuestions = (selected: QRow[], nextCourseLabel?: string) => {
    setQuizQs(selected);
    setIdx(0);
    setAnswers(new Array(selected.length).fill(null));
    setFlagged(new Array(selected.length).fill(false));
    setTimeLeft(durationMins * 60);
    setStartedAtMs(Date.now());
    setRevealed(false);
    setShowCalc(false);
    if (nextCourseLabel !== undefined) setCourse(nextCourseLabel);
    setResumableState(null);
    setPhase("exam");
  };

  const startExam = () => {
    let pool = levelPool.filter((q) => q.type === "MCQ" && Boolean(extractMCQ(q.answer)));
    if (course) {
      pool = pool.filter((q) => q.course.trim().toLowerCase() === course.trim().toLowerCase());
    }
    if (pool.length === 0) {
      showToast("error", `No CBT questions available for ${course || `${level} Level`} yet.`);
      return;
    }
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const n = count === "all" ? shuffled.length : Math.min(Number(count), shuffled.length);
    launchWithQuestions(shuffled.slice(0, n));
  };

  const resumeSavedExam = () => {
    if (!resumableState) return;
    setQuizQs(resumableState.quizQs);
    setIdx(resumableState.idx);
    setAnswers(resumableState.answers);
    setFlagged(resumableState.flagged);
    setTimeLeft(resumableState.timeLeft);
    setDurationMins(resumableState.durationMins);
    setMode(resumableState.mode);
    setLevel(resumableState.level);
    setCourse(resumableState.course);
    setStartedAtMs(resumableState.startedAtMs || Date.now());
    setResumableState(null);
    setPhase("exam");
  };

  const formatTime = (secs: number) => {
    const safe = Math.max(0, secs);
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const avgAccuracy =
    recentSessions.length > 0
      ? Math.round(
          recentSessions.reduce(
            (sum, s) => sum + (s.score / Math.max(1, s.total)) * 100,
            0
          ) / recentSessions.length
        )
      : null;

  if (phase === "setup") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p
              className="font-mono-code text-xs uppercase tracking-wider mb-1"
              style={{ color: "var(--sage)" }}
            >
              {level} Level · {levelPool.length} Practice Questions Live
            </p>
            <h1 className="font-serif-editorial text-3xl font-semibold">
              CBT Practice &amp; Exam Simulator
            </h1>
            <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
              Timed exam cockpit with keyboard shortcuts (A–D, Arrow keys, F), built-in calculator, and full solution review.
            </p>
          </div>
          <Link href="/app/materials" className="btn-outline text-xs">
            <FolderOpen className="w-3.5 h-3.5" /> Study Course PDFs First
          </Link>
        </div>

        {resumableState && (
          <div
            className="surface-card p-4 flex flex-wrap items-center justify-between gap-3"
            style={{
              backgroundColor: "var(--amber-light)",
              borderColor: "var(--amber)",
            }}
          >
            <div className="text-sm">
              <strong>Unfinished test found:</strong>{" "}
              {resumableState.course || `${resumableState.level}L Mixed`} ({resumableState.quizQs.length} questions)
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={resumeSavedExam} className="btn-ink text-xs py-1.5">
                Resume Session
              </button>
              <button
                type="button"
                onClick={() => {
                  window.sessionStorage.removeItem(ACTIVE_EXAM_KEY);
                  setResumableState(null);
                }}
                className="btn-outline text-xs py-1.5"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Setup Form */}
          <div className="surface-card p-6 space-y-5 lg:col-span-8">
            <div>
              <label className="field-label">Select Mode</label>
              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setMode("exam")}
                  className="p-4 text-left rounded-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: mode === "exam" ? "var(--sage-light)" : "var(--paper)",
                    border: `1.5px solid ${mode === "exam" ? "var(--sage)" : "var(--paper-ruled)"}`,
                  }}
                >
                  <div className="font-semibold text-sm flex items-center gap-2 mb-1">
                    <Clock className="w-4 h-4" /> Timed CBT Exam
                  </div>
                  <p className="text-xs" style={{ color: "var(--ink-soft)" }}>
                    Countdown clock, flag review, quick calculator, and graded breakdown.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("practice")}
                  className="p-4 text-left rounded-xs cursor-pointer transition-colors"
                  style={{
                    backgroundColor: mode === "practice" ? "var(--sage-light)" : "var(--paper)",
                    border: `1.5px solid ${mode === "practice" ? "var(--sage)" : "var(--paper-ruled)"}`,
                  }}
                >
                  <div className="font-semibold text-sm mb-1">Self-Paced Study</div>
                  <p className="text-xs" style={{ color: "var(--ink-soft)" }}>
                    Untimed learning mode with instant answer reveal and worked steps.
                  </p>
                </button>
              </div>
            </div>

            {/* Visual Course Picker Cards */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="field-label mb-0">Choose Course</label>
                {isAdmin && (
                  <select
                    className="field-input w-32 py-1 text-xs"
                    value={level}
                    onChange={(e) => {
                      setLevel(e.target.value);
                      setCourse("");
                    }}
                  >
                    {["100", "200", "300", "400", "500"].map((l) => (
                      <option key={l} value={l}>
                        {l} Level
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {loadingQs ? (
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="surface-inset h-16 animate-pulse" />
                  ))}
                </div>
              ) : (
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCourse("")}
                    className="p-3 rounded-xs text-left cursor-pointer transition-colors"
                    style={{
                      backgroundColor: course === "" ? "var(--sage-light)" : "var(--paper)",
                      border: `1.5px solid ${course === "" ? "var(--sage)" : "var(--paper-ruled)"}`,
                    }}
                  >
                    <div className="font-semibold text-xs">Mixed Courses</div>
                    <div className="font-mono-code text-[11px] mt-0.5" style={{ color: "var(--ink-muted)" }}>
                      {levelPool.length} total Qs
                    </div>
                  </button>

                  {courseCounts.map(([cName, cQty]) => {
                    const active = course.trim().toLowerCase() === cName.toLowerCase();
                    return (
                      <button
                        key={cName}
                        type="button"
                        onClick={() => setCourse(cName)}
                        className="p-3 rounded-xs text-left cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? "var(--sage-light)" : "var(--paper)",
                          border: `1.5px solid ${active ? "var(--sage)" : "var(--paper-ruled)"}`,
                        }}
                      >
                        <div className="font-semibold text-xs">{cName}</div>
                        <div
                          className="text-[10px] truncate mt-0.5"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {cQty} Qs · {getCourseSubtitle(cName)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="field-label" htmlFor="cbtDur">Time Limit</label>
                <select
                  id="cbtDur"
                  className="field-input"
                  disabled={mode !== "exam"}
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                >
                  <option value={10}>10 Minutes (Sprint)</option>
                  <option value={15}>15 Minutes (Standard)</option>
                  <option value={30}>30 Minutes</option>
                  <option value={60}>60 Minutes (Full Exam)</option>
                  <option value={0}>Untimed</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="cbtMatric">Matric Number (Optional)</label>
                <input
                  id="cbtMatric"
                  className="field-input"
                  placeholder="e.g. 2024/1/12345EE"
                  value={matric}
                  onChange={(e) => setMatric(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="field-label">Question Count</label>
              <div className="flex flex-wrap gap-2">
                {["5", "10", "15", "25", "all"].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setCount(opt)}
                    className="px-3.5 py-1.5 text-xs font-mono-code rounded-xs cursor-pointer"
                    style={{
                      backgroundColor: count === opt ? "var(--ink)" : "var(--paper)",
                      color: count === opt ? "var(--paper)" : "var(--ink)",
                      border: "1px solid var(--paper-ruled)",
                    }}
                  >
                    {opt === "all" ? "All Available" : `${opt} Qs`}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={startExam}
              disabled={loadingQs || levelPool.length === 0}
              className="btn-ink px-6 py-2.5"
            >
              <Play className="w-4 h-4" /> Launch Test Session
            </button>
          </div>

          {/* Right Summary Rail */}
          <div className="space-y-4 lg:col-span-4">
            <div className="surface-card p-5 space-y-3">
              <div className="font-mono-code text-xs uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
                Your CBT Stats
              </div>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="surface-inset p-3">
                  <div className="font-mono-code text-2xl font-bold">{recentSessions.length}</div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Attempts</div>
                </div>
                <div className="surface-inset p-3">
                  <div className="font-mono-code text-2xl font-bold" style={{ color: "var(--sage)" }}>
                    {avgAccuracy !== null ? `${avgAccuracy}%` : "—"}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Avg Score</div>
                </div>
              </div>
            </div>

            <div className="surface-card p-5 space-y-2.5 text-xs" style={{ color: "var(--ink-soft)" }}>
              <div className="font-mono-code uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
                Keyboard Shortcuts
              </div>
              <div className="flex justify-between">
                <span>Select option</span>
                <span className="font-mono-code font-semibold">A / B / C / D</span>
              </div>
              <div className="flex justify-between">
                <span>Previous / Next</span>
                <span className="font-mono-code font-semibold">← / →</span>
              </div>
              <div className="flex justify-between">
                <span>Flag for review</span>
                <span className="font-mono-code font-semibold">F</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "exam") {
    const q = quizQs[idx];
    const parsed = extractMCQ(q.answer);
    const answeredCount = answers.filter(Boolean).length;
    const flaggedCount = flagged.filter(Boolean).length;
    const progressPct = Math.round((answeredCount / Math.max(1, quizQs.length)) * 100);

    return (
      <div className="space-y-3 md:space-y-5 pb-20 lg:pb-0">
        {/* Compact Single-Row Top Cockpit Bar */}
        <div
          className="surface-card px-3 py-2.5 md:p-4 flex items-center justify-between gap-2 sticky top-14 z-20"
          style={{ backgroundColor: "var(--paper-bright)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs shrink-0"
              style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
            >
              {q.course}
            </span>
            <span
              className="font-mono-code text-[11px] shrink-0"
              style={{ color: "var(--ink-muted)" }}
            >
              {idx + 1}/{quizQs.length}
            </span>
          </div>

          {mode === "exam" && durationMins > 0 && (
            <div
              className="font-mono-code text-xs md:text-sm font-bold px-2.5 py-1 rounded-xs inline-flex items-center gap-1 shrink-0"
              style={{
                backgroundColor: timeLeft <= 60 ? "var(--red-light)" : "var(--paper)",
                color: timeLeft <= 60 ? "var(--red)" : "var(--ink)",
                border: `1px solid ${timeLeft <= 60 ? "var(--red)" : "var(--paper-ruled)"}`,
              }}
            >
              <Clock className="w-3.5 h-3.5" /> {formatTime(timeLeft)}
            </div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowCalc((c) => !c)}
              className="btn-outline text-xs py-1 px-2"
              title="Open Quick Calculator"
              aria-label="Calculator"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Calc</span>
            </button>
            <button
              type="button"
              onClick={() => setFlagged((prev) => prev.map((v, i) => (i === idx ? !v : v)))}
              className="btn-outline text-xs py-1 px-2"
              style={
                flagged[idx]
                  ? { borderColor: "var(--amber)", color: "var(--amber)", backgroundColor: "var(--amber-light)" }
                  : undefined
              }
              aria-label="Flag question"
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{flagged[idx] ? "Flagged" : "Flag"}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="btn-sage text-xs py-1 px-2.5"
            >
              Submit
            </button>
          </div>
        </div>

        {/* 2-Column Exam Grid (Single focused card on mobile) */}
        <div className="grid lg:grid-cols-12 gap-4 md:gap-5 items-start">
          {/* Question Card */}
          <div className="surface-card p-4 md:p-6 space-y-3.5 md:space-y-5 lg:col-span-8">
            <div
              className="w-full h-1.5 rounded-xs overflow-hidden"
              style={{ backgroundColor: "var(--paper-darker)" }}
            >
              <div
                className="h-full transition-all duration-200"
                style={{ width: `${progressPct}%`, backgroundColor: "var(--sage)" }}
              />
            </div>

            <p className="text-[15px] md:text-lg leading-snug md:leading-relaxed font-medium">
              {q.question}
            </p>

            {parsed && (
              <div className="space-y-2 md:space-y-2.5">
                {(["A", "B", "C", "D"] as const).map((letter) => {
                  const selected = answers[idx] === letter;
                  const showLiveFeedback = mode === "practice" && revealed;
                  const isCorrectOpt = letter === parsed.correct;

                  let bg = selected ? "var(--sage-light)" : "var(--paper)";
                  let border = selected ? "var(--sage)" : "var(--paper-ruled)";
                  if (showLiveFeedback && isCorrectOpt) {
                    bg = "var(--sage-light)";
                    border = "var(--sage)";
                  } else if (showLiveFeedback && selected && !isCorrectOpt) {
                    bg = "var(--red-light)";
                    border = "var(--red)";
                  }

                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => prev.map((v, i) => (i === idx ? letter : v)))
                      }
                      className="w-full p-2.5 md:p-3.5 rounded-xs text-left text-sm flex items-center gap-2.5 md:gap-3 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: bg,
                        border: `1.5px solid ${border}`,
                      }}
                    >
                      <span
                        className="font-mono-code font-bold text-xs w-6 h-6 rounded-xs inline-flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: selected ? "var(--sage)" : "var(--paper-darker)",
                          color: selected ? "var(--paper-bright)" : "var(--ink)",
                        }}
                      >
                        {letter}
                      </span>
                      <span className="flex-1 leading-snug">{parsed.options[letter]}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {mode === "practice" && (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setRevealed((r) => !r)}
                  className="btn-outline text-xs py-1.5"
                >
                  {revealed ? "Hide Solution" : "Check Answer & Solution"}
                </button>
                {revealed && parsed && (
                  <div
                    className="p-3 rounded-xs text-sm space-y-1"
                    style={{
                      backgroundColor: "var(--paper)",
                      borderLeft: "3px solid var(--sage)",
                    }}
                  >
                    <div className="font-semibold text-xs" style={{ color: "var(--sage)" }}>
                      Correct Answer: Option {parsed.correct}
                    </div>
                    {parsed.explanation && (
                      <p className="text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                        {parsed.explanation}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Desktop Prev / Next */}
            <div
              className="hidden lg:flex items-center justify-between pt-4"
              style={{ borderTop: "1px solid var(--paper-ruled)" }}
            >
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => {
                  setIdx((i) => i - 1);
                  setRevealed(false);
                }}
                className="btn-outline"
              >
                <ChevronLeft className="w-4 h-4" /> Previous
              </button>
              <button
                type="button"
                onClick={() => {
                  if (idx < quizQs.length - 1) {
                    setIdx((i) => i + 1);
                    setRevealed(false);
                  } else {
                    setShowSubmitModal(true);
                  }
                }}
                className="btn-ink"
              >
                {idx === quizQs.length - 1 ? "Review & Submit" : "Next"}{" "}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Desktop Question Navigator Palette */}
          <div className="hidden lg:block surface-card p-5 space-y-4 lg:col-span-4 lg:sticky lg:top-32">
            <div className="font-mono-code text-xs uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
              Question Navigator
            </div>
            <div className="flex flex-wrap gap-2">
              {quizQs.map((_, i) => {
                const isCurr = i === idx;
                const isAns = Boolean(answers[i]);
                const isFlg = flagged[i];
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setIdx(i);
                      setRevealed(false);
                    }}
                    className="w-9 h-9 rounded-xs font-mono-code text-xs font-semibold cursor-pointer"
                    style={{
                      backgroundColor: isCurr
                        ? "var(--ink)"
                        : isFlg
                        ? "var(--amber-light)"
                        : isAns
                        ? "var(--sage-light)"
                        : "var(--paper)",
                      color: isCurr
                        ? "var(--paper)"
                        : isFlg
                        ? "var(--amber)"
                        : isAns
                        ? "var(--sage)"
                        : "var(--ink)",
                      border: `1px solid ${
                        isFlg ? "var(--amber)" : isAns ? "var(--sage)" : "var(--paper-ruled)"
                      }`,
                    }}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-3 font-mono-code text-[10px]" style={{ borderTop: "1px solid var(--paper-ruled)", color: "var(--ink-muted)" }}>
              <span>{answeredCount} Done</span>
              <span>{quizQs.length - answeredCount} Left</span>
              <span>{flaggedCount} Flagged</span>
            </div>
          </div>
        </div>

        <QuickCalcDrawer open={showCalc} onClose={() => setShowCalc(false)} />

        {/* Mobile Sticky Exam Action Bar (Prev / Navigator / Next) */}
        <div
          className="lg:hidden fixed bottom-14 inset-x-0 z-30 px-3 py-2 flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--paper-bright)",
            borderTop: "1px solid var(--paper-ruled)",
          }}
        >
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => {
              setIdx((i) => i - 1);
              setRevealed(false);
            }}
            className="btn-outline text-xs py-2 px-3 flex-1 justify-center"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </button>

          <button
            type="button"
            onClick={() => setShowMobileNav((v) => !v)}
            className="btn-outline text-xs py-2 px-3 font-mono-code"
          >
            {answeredCount}/{quizQs.length}
          </button>

          <button
            type="button"
            onClick={() => {
              if (idx < quizQs.length - 1) {
                setIdx((i) => i + 1);
                setRevealed(false);
              } else {
                setShowSubmitModal(true);
              }
            }}
            className="btn-ink text-xs py-2 px-3 flex-1 justify-center"
          >
            {idx === quizQs.length - 1 ? "Submit" : "Next"}
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile Question Navigator Drawer */}
        {showMobileNav && (
          <div
            className="lg:hidden fixed inset-0 z-50 bg-black/50 flex items-end"
            onClick={() => setShowMobileNav(false)}
          >
            <div
              className="surface-card w-full p-5 rounded-t-md space-y-4 max-h-[65vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-code text-xs font-semibold uppercase tracking-wider">
                  Jump to Question ({answeredCount}/{quizQs.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowMobileNav(false)}
                  className="btn-outline text-xs py-1 px-2"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {quizQs.map((_, i) => {
                  const isCurr = i === idx;
                  const isAns = Boolean(answers[i]);
                  const isFlg = flagged[i];
                  return (
                    <button
                      key={`mob-${i}`}
                      type="button"
                      onClick={() => {
                        setIdx(i);
                        setRevealed(false);
                        setShowMobileNav(false);
                      }}
                      className="w-10 h-10 rounded-xs font-mono-code text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: isCurr
                          ? "var(--ink)"
                          : isFlg
                          ? "var(--amber-light)"
                          : isAns
                          ? "var(--sage-light)"
                          : "var(--paper)",
                        color: isCurr
                          ? "var(--paper)"
                          : isFlg
                          ? "var(--amber)"
                          : isAns
                          ? "var(--sage)"
                          : "var(--ink)",
                        border: `1px solid ${
                          isFlg ? "var(--amber)" : isAns ? "var(--sage)" : "var(--paper-ruled)"
                        }`,
                      }}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {showSubmitModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="surface-card max-w-md w-full p-6 space-y-4">
              <h3 className="font-serif-editorial text-xl font-semibold">Ready to Submit?</h3>
              <div className="grid grid-cols-3 gap-3 text-center font-mono-code">
                <div className="surface-inset p-3">
                  <div className="text-xl font-bold" style={{ color: "var(--sage)" }}>
                    {answeredCount}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Answered</div>
                </div>
                <div className="surface-inset p-3">
                  <div className="text-xl font-bold" style={{ color: "var(--amber)" }}>
                    {quizQs.length - answeredCount}
                  </div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Unanswered</div>
                </div>
                <div className="surface-inset p-3">
                  <div className="text-xl font-bold">{flaggedCount}</div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Flagged</div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="btn-outline"
                >
                  Continue Exam
                </button>
                <button type="button" onClick={() => void finishExam()} className="btn-ink">
                  Confirm &amp; Grade
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // RESULTS & FULL OPTION A-D WORKED SOLUTION REVIEW
  const graded = quizQs.map((q, i) => {
    const parsed = extractMCQ(q.answer);
    const isCorrect = Boolean(parsed && parsed.correct && answers[i] === parsed.correct);
    return { q, i, parsed, userChoice: answers[i], isCorrect, isFlagged: flagged[i] };
  });
  const score = graded.filter((g) => g.isCorrect).length;
  const pct = Math.round((score / Math.max(1, quizQs.length)) * 100);
  const missedQuestions = graded.filter((g) => !g.isCorrect).map((g) => g.q);
  const gradeInfo = getGradeLabel(pct);

  const filteredReview = graded.filter((g) => {
    if (reviewFilter === "correct") return g.isCorrect;
    if (reviewFilter === "missed") return !g.isCorrect;
    if (reviewFilter === "flagged") return g.isFlagged;
    return true;
  });

  return (
    <div className="max-w-4xl space-y-6">
      <div className="surface-card p-8 text-center space-y-3">
        <div className="inline-flex items-center gap-3">
          <span className="font-mono-code text-4xl font-bold">
            {score} / {quizQs.length}
          </span>
          <span
            className="font-mono-code text-lg font-bold px-3 py-1 rounded-xs"
            style={{
              backgroundColor: pct >= 50 ? "var(--sage-light)" : "var(--red-light)",
              color: gradeInfo.color,
            }}
          >
            {pct}% · Grade {gradeInfo.grade}
          </span>
        </div>
        <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
          {gradeInfo.remark}{" "}
          {finishedElapsedSec > 0 ? `Completed in ${formatTime(finishedElapsedSec)}.` : ""}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-3">
          {missedQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => launchWithQuestions(missedQuestions)}
              className="btn-sage"
            >
              <RotateCcw className="w-4 h-4" /> Retry Missed ({missedQuestions.length})
            </button>
          )}
          <button type="button" onClick={() => setPhase("setup")} className="btn-ink">
            New Test Session
          </button>
          <Link href="/app/materials" className="btn-outline">
            Open Course Library
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "correct", "missed", "flagged"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setReviewFilter(f)}
            className="px-3.5 py-1.5 rounded-xs text-xs font-semibold capitalize cursor-pointer"
            style={{
              backgroundColor: reviewFilter === f ? "var(--ink)" : "var(--paper-bright)",
              color: reviewFilter === f ? "var(--paper)" : "var(--ink)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            {f} (
            {f === "all"
              ? graded.length
              : f === "correct"
              ? score
              : f === "missed"
              ? missedQuestions.length
              : graded.filter((g) => g.isFlagged).length}
            )
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filteredReview.map((item) => (
          <div key={item.q.id} className="surface-card p-5 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono-code">
              <span>
                Q{item.i + 1} · {item.q.course}
              </span>
              <span
                className="inline-flex items-center gap-1 font-semibold"
                style={{ color: item.isCorrect ? "var(--sage)" : "var(--red)" }}
              >
                {item.isCorrect ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5" /> Missed
                  </>
                )}
              </span>
            </div>

            <p className="text-sm font-medium leading-relaxed">{item.q.question}</p>

            {item.parsed && (
              <div className="grid sm:grid-cols-2 gap-2">
                {(["A", "B", "C", "D"] as const).map((letter) => {
                  const isCorrectOpt = letter === item.parsed?.correct;
                  const isUserPick = letter === item.userChoice;
                  return (
                    <div
                      key={letter}
                      className="p-2.5 rounded-xs text-xs flex items-start gap-2"
                      style={{
                        backgroundColor: isCorrectOpt
                          ? "var(--sage-light)"
                          : isUserPick
                          ? "var(--red-light)"
                          : "var(--paper)",
                        border: `1px solid ${
                          isCorrectOpt
                            ? "var(--sage)"
                            : isUserPick
                            ? "var(--red)"
                            : "var(--paper-ruled)"
                        }`,
                      }}
                    >
                      <strong className="font-mono-code">{letter}.</strong>
                      <span className="flex-1">{item.parsed?.options[letter]}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {item.parsed?.explanation && (
              <div
                className="p-3 rounded-xs text-xs leading-relaxed"
                style={{
                  backgroundColor: "var(--paper)",
                  borderLeft: "3px solid var(--sage)",
                  color: "var(--ink-soft)",
                }}
              >
                <strong>Explanation:</strong> {item.parsed.explanation}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CBTPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-card p-8 h-48 animate-pulse" />
      }
    >
      <CBTPageContent />
    </Suspense>
  );
}
