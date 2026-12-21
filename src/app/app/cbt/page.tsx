"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Clock, Flag, ChevronLeft, ChevronRight, Play, RotateCcw } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { extractMCQ } from "@/lib/mcq";

interface QRow {
  id: number;
  level: string;
  course: string;
  type: string;
  question: string;
  answer: string;
}

export default function CBTPage() {
  const { profile, isAdmin } = useScholarProfile();
  const { showToast } = useToast();

  const [allQuestions, setAllQuestions] = useState<QRow[]>([]);
  const [phase, setPhase] = useState<"setup" | "exam" | "results">("setup");
  const [mode, setMode] = useState<"exam" | "practice">("exam");
  const [level, setLevel] = useState("100");
  const [course, setCourse] = useState("");
  const [count, setCount] = useState("10");
  const [durationMins, setDurationMins] = useState(15);
  const [matric, setMatric] = useState("");

  const [quizQs, setQuizQs] = useState<QRow[]>([]);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(string | null)[]>([]);
  const [flagged, setFlagged] = useState<boolean[]>([]);
  const [timeLeft, setTimeLeft] = useState(0);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<"all" | "correct" | "missed" | "flagged">("all");
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (profile?.level && !isAdmin) setLevel(profile.level);
  }, [profile?.level, isAdmin]);

  useEffect(() => {
    fetch("/api/questions")
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => setAllQuestions(j.data || []));
  }, [profile?.level]);

  const finishExam = useCallback(async () => {
    setShowSubmitModal(false);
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

    await fetch("/api/quiz-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        matricNumber: matric,
        level: quizQs[0]?.level || level,
        course: course || quizQs[0]?.course || "Mixed Courses",
        questionType: mode === "exam" ? "Timed CBT" : "Practice",
        score,
        total: quizQs.length,
        missedData: missed.map((m) => ({ id: m.id, course: m.course, question: m.question })),
      }),
    }).catch(() => {});
  }, [answers, course, level, matric, mode, quizQs]);

  // Countdown timer
  useEffect(() => {
    if (phase !== "exam" || mode !== "exam" || durationMins <= 0) return;
    if (timeLeft <= 0) {
      showToast("error", "Time is up! Submitting your CBT exam.");
      finishExam();
      return;
    }
    const t = setInterval(() => setTimeLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [phase, mode, durationMins, timeLeft, finishExam, showToast]);

  const levelPool = allQuestions.filter((q) => q.level === level);
  const courses = Array.from(new Set(levelPool.map((q) => q.course))).sort();

  const startExam = () => {
    let pool = levelPool.filter((q) => q.type === "MCQ");
    if (course) pool = pool.filter((q) => q.course === course);
    if (pool.length === 0) {
      pool = course ? levelPool.filter((q) => q.course === course) : levelPool;
    }
    if (pool.length === 0) {
      showToast("error", `No questions available for ${level} Level yet.`);
      return;
    }
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    const n = count === "all" ? shuffled.length : Math.min(Number(count), shuffled.length);
    const selected = shuffled.slice(0, n);
    setQuizQs(selected);
    setIdx(0);
    setAnswers(new Array(selected.length).fill(null));
    setFlagged(new Array(selected.length).fill(false));
    setTimeLeft(durationMins * 60);
    setRevealed(false);
    setPhase("exam");
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (phase === "setup") {
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="font-serif-editorial text-3xl font-semibold">CBT Practice &amp; Exam Simulator</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Simulate real FUT Minna timed e-exams or practice step-by-step with immediate solutions.
          </p>
        </div>

        <div className="surface-card p-6 space-y-5">
          <div>
            <label className="field-label">Exam Mode</label>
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
                  Countdown clock, question jump palette, and final performance breakdown.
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
                  Untimed practice with instant answer reveal on each question.
                </p>
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="field-label" htmlFor="cbtLevel">Academic Level</label>
              <select
                id="cbtLevel"
                className="field-input"
                value={level}
                disabled={!isAdmin}
                onChange={(e) => {
                  setLevel(e.target.value);
                  setCourse("");
                }}
              >
                {["100", "200", "300", "400", "500"].map((l) => (
                  <option key={l} value={l}>
                    {l} Level {!isAdmin && l === profile?.level ? "(Your Level)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label" htmlFor="cbtCourse">Course</label>
              <select
                id="cbtCourse"
                className="field-input"
                value={course}
                onChange={(e) => setCourse(e.target.value)}
              >
                <option value="">All Courses ({levelPool.length} Qs)</option>
                {courses.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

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
            <label className="field-label">Number of Questions</label>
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

          <button type="button" onClick={startExam} className="btn-ink px-6 py-2.5">
            <Play className="w-4 h-4" /> Launch Test Session
          </button>
        </div>
      </div>
    );
  }

  if (phase === "exam") {
    const q = quizQs[idx];
    const parsed = extractMCQ(q.answer);
    const answeredCount = answers.filter(Boolean).length;
    const flaggedCount = flagged.filter(Boolean).length;

    return (
      <div className="max-w-4xl space-y-5">
        {/* Sticky CBT Bar */}
        <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-mono-code text-xs font-semibold px-2.5 py-1 rounded-xs" style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}>
              {q.level}L · {q.course}
            </span>
            <span className="font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
              Question {idx + 1} of {quizQs.length}
            </span>
          </div>

          {mode === "exam" && durationMins > 0 && (
            <div
              className="font-mono-code text-sm font-bold px-3 py-1 rounded-xs inline-flex items-center gap-1.5"
              style={{
                backgroundColor: timeLeft <= 60 ? "var(--red-light)" : "var(--paper)",
                color: timeLeft <= 60 ? "var(--red)" : "var(--ink)",
                border: `1px solid ${timeLeft <= 60 ? "var(--red)" : "var(--paper-ruled)"}`,
              }}
            >
              <Clock className="w-4 h-4" /> {formatTime(timeLeft)}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setFlagged((prev) => prev.map((v, i) => (i === idx ? !v : v)))
              }
              className="btn-outline text-xs py-1.5"
              style={flagged[idx] ? { borderColor: "var(--amber)", color: "var(--amber)", backgroundColor: "var(--amber-light)" } : undefined}
            >
              <Flag className="w-3.5 h-3.5" /> {flagged[idx] ? "Flagged" : "Flag"}
            </button>
            <button type="button" onClick={() => setShowSubmitModal(true)} className="btn-sage text-xs py-1.5">
              Submit Test
            </button>
          </div>
        </div>

        {/* Question Card */}
        <div className="surface-card p-6 space-y-5">
          <p className="text-base md:text-lg leading-relaxed">{q.question}</p>

          {parsed && (
            <div className="space-y-2.5">
              {(["A", "B", "C", "D"] as const).map((letter) => {
                const selected = answers[idx] === letter;
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() =>
                      setAnswers((prev) => prev.map((v, i) => (i === idx ? letter : v)))
                    }
                    className="w-full p-3.5 rounded-xs text-left text-sm flex items-center gap-3 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: selected ? "var(--sage-light)" : "var(--paper)",
                      border: `1.5px solid ${selected ? "var(--sage)" : "var(--paper-ruled)"}`,
                    }}
                  >
                    <span className="font-mono-code font-bold text-xs w-6 h-6 rounded-xs inline-flex items-center justify-center shrink-0" style={{ backgroundColor: "var(--paper-darker)" }}>
                      {letter}
                    </span>
                    <span>{parsed.options[letter]}</span>
                  </button>
                );
              })}
            </div>
          )}

          {mode === "practice" && (
            <div>
              <button type="button" onClick={() => setRevealed((r) => !r)} className="btn-outline text-xs">
                {revealed ? "Hide Solution" : "Reveal Solution"}
              </button>
              {revealed && (
                <div className="mt-3 p-4 rounded-xs text-sm" style={{ backgroundColor: "var(--paper)", borderLeft: "3px solid var(--sage)" }}>
                  {parsed ? `Correct Answer: Option ${parsed.correct}` : q.answer || "No solution provided."}
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-between pt-4" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => { setIdx((i) => i - 1); setRevealed(false); }}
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
              {idx === quizQs.length - 1 ? "Review & Submit" : "Next"} <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Question Palette */}
        <div className="surface-card p-5">
          <div className="font-mono-code text-xs uppercase tracking-wider mb-3" style={{ color: "var(--ink-muted)" }}>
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
                  onClick={() => { setIdx(i); setRevealed(false); }}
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
                    border: `1px solid ${isFlg ? "var(--amber)" : isAns ? "var(--sage)" : "var(--paper-ruled)"}`,
                  }}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Submit Modal */}
        {showSubmitModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="surface-card max-w-md w-full p-6 space-y-4">
              <h3 className="font-serif-editorial text-xl font-semibold">Ready to Submit?</h3>
              <div className="grid grid-cols-3 gap-3 text-center font-mono-code">
                <div className="surface-inset p-3">
                  <div className="text-xl font-bold" style={{ color: "var(--sage)" }}>{answeredCount}</div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Answered</div>
                </div>
                <div className="surface-inset p-3">
                  <div className="text-xl font-bold" style={{ color: "var(--amber)" }}>{quizQs.length - answeredCount}</div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Unanswered</div>
                </div>
                <div className="surface-inset p-3">
                  <div className="text-xl font-bold">{flaggedCount}</div>
                  <div className="text-[11px]" style={{ color: "var(--ink-muted)" }}>Flagged</div>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowSubmitModal(false)} className="btn-outline">
                  Continue Exam
                </button>
                <button type="button" onClick={finishExam} className="btn-ink">
                  Confirm &amp; Grade
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Results Phase
  const graded = quizQs.map((q, i) => {
    const parsed = extractMCQ(q.answer);
    const isCorrect = Boolean(parsed && parsed.correct && answers[i] === parsed.correct);
    return { q, i, parsed, userChoice: answers[i], isCorrect, isFlagged: flagged[i] };
  });
  const score = graded.filter((g) => g.isCorrect).length;
  const pct = Math.round((score / Math.max(1, quizQs.length)) * 100);
  const filteredReview = graded.filter((g) => {
    if (reviewFilter === "correct") return g.isCorrect;
    if (reviewFilter === "missed") return !g.isCorrect;
    if (reviewFilter === "flagged") return g.isFlagged;
    return true;
  });

  return (
    <div className="max-w-4xl space-y-6">
      <div className="surface-card p-8 text-center space-y-3">
        <div className="font-mono-code text-4xl font-bold">
          {score} / {quizQs.length}
        </div>
        <div
          className="font-mono-code text-xl font-bold"
          style={{ color: pct >= 70 ? "var(--sage)" : pct >= 50 ? "var(--amber)" : "var(--red)" }}
        >
          {pct}%
        </div>
        <p className="text-sm" style={{ color: "var(--ink-soft)" }}>
          {pct >= 70 ? "Outstanding performance! Solid exam readiness." : "Good effort! Review the missed questions below."}
        </p>
        <div className="flex justify-center gap-3 pt-3">
          <button type="button" onClick={() => setPhase("setup")} className="btn-ink">
            <RotateCcw className="w-4 h-4" /> New Test Session
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "correct", "missed", "flagged"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setReviewFilter(f)}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer"
            style={{
              backgroundColor: reviewFilter === f ? "var(--ink)" : "var(--paper-bright)",
              color: reviewFilter === f ? "var(--paper)" : "var(--ink)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filteredReview.map((item) => (
          <div key={item.q.id} className="surface-card p-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono-code">
              <span>Q{item.i + 1} · {item.q.course}</span>
              <span style={{ color: item.isCorrect ? "var(--sage)" : "var(--red)" }}>
                {item.isCorrect ? "✓ Correct" : "✕ Missed"}
              </span>
            </div>
            <p className="text-sm">{item.q.question}</p>
            <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
              Your answer: <strong>{item.userChoice || "Skipped"}</strong> · Correct:{" "}
              <strong style={{ color: "var(--sage)" }}>{item.parsed?.correct || item.q.answer}</strong>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
