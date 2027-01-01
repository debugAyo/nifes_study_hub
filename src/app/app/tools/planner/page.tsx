"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Circle,
  FileText,
  Plus,
  Trash2,
} from "lucide-react";

type Difficulty = "Easy" | "Moderate" | "Heavy";

interface Checkpoint {
  id: string;
  label: string;
  targetDate: string; // YYYY-MM-DD
  done: boolean;
}

interface ExamEntry {
  id: string;
  course: string;
  title: string;
  examDate: string; // YYYY-MM-DD
  difficulty: Difficulty;
  checkpoints: Checkpoint[];
}

const STORAGE_KEY = "nifes_exam_planner_v1";

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function addDays(dateStr: string, delta: number) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + delta);
  return d.toISOString().slice(0, 10);
}

function daysUntil(dateStr: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function buildCheckpoints(examDate: string, difficulty: Difficulty): Checkpoint[] {
  const today = new Date().toISOString().slice(0, 10);
  const offsets =
    difficulty === "Heavy"
      ? [
          { daysBefore: 14, label: "Day 14: Core concepts & outline" },
          { daysBefore: 7, label: "Day 7: Past questions pass 1" },
          { daysBefore: 3, label: "Day 3: Weak topics & formulas" },
          { daysBefore: 1, label: "Day 1: Timed CBT final mock" },
        ]
      : difficulty === "Moderate"
      ? [
          { daysBefore: 7, label: "Day 7: Notes & active recall" },
          { daysBefore: 3, label: "Day 3: Past questions review" },
          { daysBefore: 1, label: "Day 1: Timed CBT final mock" },
        ]
      : [
          { daysBefore: 3, label: "Day 3: Quick summary review" },
          { daysBefore: 1, label: "Day 1: Final practice check" },
        ];

  return offsets.map((o) => {
    const candidate = addDays(examDate, -o.daysBefore);
    return {
      id: uid("cp"),
      label: o.label,
      targetDate: candidate < today ? today : candidate,
      done: false,
    };
  });
}

export default function ExamPlannerPage() {
  const [exams, setExams] = useState<ExamEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [course, setCourse] = useState("");
  const [title, setTitle] = useState("");
  const [examDate, setExamDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [difficulty, setDifficulty] = useState<Difficulty>("Heavy");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ExamEntry[];
        if (Array.isArray(parsed)) setExams(parsed);
      }
    } catch {
      // ignore
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(exams));
    } catch {
      // ignore
    }
  }, [exams, hydrated]);

  const sortedExams = useMemo(() => {
    return [...exams].sort((a, b) => a.examDate.localeCompare(b.examDate));
  }, [exams]);

  const handleAddExam = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCourse = course.trim().toUpperCase();
    if (!cleanCourse || !examDate) return;
    const entry: ExamEntry = {
      id: uid("ex"),
      course: cleanCourse,
      title: title.trim() || `${cleanCourse} Examination`,
      examDate,
      difficulty,
      checkpoints: buildCheckpoints(examDate, difficulty),
    };
    setExams((prev) => [...prev, entry]);
    setCourse("");
    setTitle("");
  };

  const toggleCheckpoint = (examId: string, cpId: string) => {
    setExams((prev) =>
      prev.map((ex) => {
        if (ex.id !== examId) return ex;
        return {
          ...ex,
          checkpoints: ex.checkpoints.map((cp) => {
            if (cp.id !== cpId) return cp;
            const nextDone = !cp.done;
            if (nextDone) {
              fetch("/api/activity", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  kind: "course",
                  title: `${ex.course}: ${cp.label}`,
                  course: ex.course,
                  level: "100",
                  badge: "Plan",
                }),
              }).catch(() => {});
            }
            return { ...cp, done: nextDone };
          }),
        };
      })
    );
  };

  const removeExam = (examId: string) => {
    setExams((prev) => prev.filter((ex) => ex.id !== examId));
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link
          href="/app/tools"
          className="inline-flex items-center gap-1 font-mono-code text-[11px] uppercase tracking-wider mb-2 hover:underline"
          style={{ color: "var(--ink-muted)" }}
        >
          <ArrowLeft className="w-3 h-3" /> All Tools
        </Link>
        <h1 className="font-serif-editorial text-3xl font-semibold">
          Exam Countdown & Revision Planner
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Add upcoming tests or exams to generate backward-mapped spaced revision
          checkpoints. Checking off a checkpoint logs to your Study Streak.
        </p>
      </div>

      {/* Add Exam Form */}
      <form onSubmit={handleAddExam} className="surface-card p-5 space-y-4">
        <div className="font-semibold text-sm">Add Exam or Test Date</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="field-label">Course Code</label>
            <input
              className="field-input"
              placeholder="e.g. MTH 101"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="field-label">Title (Optional)</label>
            <input
              className="field-input"
              placeholder="e.g. First Semester Exam"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Exam Date</label>
            <input
              type="date"
              className="field-input font-mono-code"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="field-label">Course Load</label>
            <select
              className="field-input"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            >
              <option value="Heavy">Heavy (4 checkpoints)</option>
              <option value="Moderate">Moderate (3 checkpoints)</option>
              <option value="Easy">Easy (2 checkpoints)</option>
            </select>
          </div>
        </div>
        <button type="submit" className="btn-ink text-xs">
          <Plus className="w-3.5 h-3.5" /> Generate Revision Plan
        </button>
      </form>

      {/* Exam Cards */}
      {sortedExams.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-2">
          <CalendarClock className="w-8 h-8 mx-auto" style={{ color: "var(--sage)" }} />
          <div className="font-serif-editorial text-xl font-semibold">
            No exams scheduled yet
          </div>
          <p className="text-sm max-w-md mx-auto" style={{ color: "var(--ink-muted)" }}>
            Add your first test or exam above and we will map out spaced review days
            automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedExams.map((ex) => {
            const left = daysUntil(ex.examDate);
            const completed = ex.checkpoints.filter((c) => c.done).length;
            const total = ex.checkpoints.length || 1;
            const pct = Math.round((completed / total) * 100);
            const urgent = left >= 0 && left <= 3;

            return (
              <div key={ex.id} className="surface-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="font-mono-code text-xs font-semibold px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor: "var(--sage-light)",
                          color: "var(--sage)",
                        }}
                      >
                        {ex.course}
                      </span>
                      <span
                        className="font-mono-code text-[11px] uppercase tracking-wider px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor: urgent
                            ? "var(--red-light)"
                            : "var(--paper)",
                          color: urgent ? "var(--red)" : "var(--ink-muted)",
                          border: "1px solid var(--paper-ruled)",
                        }}
                      >
                        {left < 0
                          ? "Passed"
                          : left === 0
                          ? "Today"
                          : `${left} ${left === 1 ? "day" : "days"} left`}
                      </span>
                    </div>
                    <h2 className="font-serif-editorial text-xl font-semibold mt-1.5">
                      {ex.title}
                    </h2>
                    <div
                      className="font-mono-code text-xs mt-0.5"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      Exam date: {ex.examDate} · {ex.difficulty} load · {completed}/{total}{" "}
                      checkpoints done
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExam(ex.id)}
                    className="p-1.5 cursor-pointer"
                    style={{ color: "var(--red)" }}
                    aria-label="Remove exam"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Progress Bar */}
                <div
                  className="w-full h-1.5 rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--paper-darker)" }}
                >
                  <div
                    className="h-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: "var(--sage)" }}
                  />
                </div>

                {/* Checkpoints */}
                <div className="space-y-2">
                  {ex.checkpoints.map((cp) => (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => toggleCheckpoint(ex.id, cp.id)}
                      className="w-full surface-inset px-3.5 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {cp.done ? (
                          <CheckCircle2
                            className="w-4 h-4 shrink-0"
                            style={{ color: "var(--sage)" }}
                          />
                        ) : (
                          <Circle
                            className="w-4 h-4 shrink-0"
                            style={{ color: "var(--ink-muted)" }}
                          />
                        )}
                        <span
                          className={`text-sm truncate ${cp.done ? "line-through opacity-65" : ""}`}
                        >
                          {cp.label}
                        </span>
                      </span>
                      <span
                        className="font-mono-code text-[11px] shrink-0"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {cp.targetDate}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Quick Portal Links */}
                <div
                  className="pt-3 flex flex-wrap gap-2"
                  style={{ borderTop: "1px solid var(--paper-ruled)" }}
                >
                  <Link href="/app/materials" className="btn-outline text-xs">
                    <FileText className="w-3.5 h-3.5" /> Open Course Folder
                  </Link>
                  <Link href="/app/cbt" className="btn-outline text-xs">
                    <BookOpen className="w-3.5 h-3.5" /> Practice CBT Mock
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
