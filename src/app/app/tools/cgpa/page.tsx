"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Printer, Target, Trash2 } from "lucide-react";

const GRADE_POINTS: Record<string, number> = {
  A: 5,
  B: 4,
  C: 3,
  D: 2,
  E: 1,
  F: 0,
};

const STORAGE_KEY = "nifes_cgpa_transcript_v1";

interface CourseRow {
  id: string;
  code: string;
  units: number;
  grade: string;
}

interface SemesterBlock {
  id: string;
  label: string;
  courses: CourseRow[];
}

const DEFAULT_SEMESTERS: SemesterBlock[] = [
  {
    id: "sem-100-1",
    label: "100 Level - First Semester",
    courses: [
      { id: "c-1", code: "MTH 101", units: 3, grade: "A" },
      { id: "c-2", code: "PHY 101", units: 3, grade: "B" },
      { id: "c-3", code: "CHM 101", units: 3, grade: "A" },
      { id: "c-4", code: "GST 110", units: 2, grade: "A" },
    ],
  },
];

const TARGET_PRESETS = [
  { label: "First Class", value: 4.5 },
  { label: "Second Class Upper (2:1)", value: 3.5 },
  { label: "Second Class Lower (2:2)", value: 2.4 },
];

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function getStanding(cgpa: number) {
  if (cgpa >= 4.5) return "First Class Honours";
  if (cgpa >= 3.5) return "Second Class Upper (2:1)";
  if (cgpa >= 2.4) return "Second Class Lower (2:2)";
  if (cgpa >= 1.5) return "Third Class";
  return "Pass / Probation";
}

function calcStats(courses: CourseRow[]) {
  const units = courses.reduce((s, r) => s + (Math.max(0, Number(r.units)) || 0), 0);
  const points = courses.reduce(
    (s, r) => s + (Math.max(0, Number(r.units)) || 0) * (GRADE_POINTS[r.grade] ?? 0),
    0
  );
  return { units, points, gpa: units > 0 ? points / units : 0 };
}

export default function CGPAPage() {
  const [semesters, setSemesters] = useState<SemesterBlock[]>(DEFAULT_SEMESTERS);
  const [hydrated, setHydrated] = useState(false);

  const [targetCgpa, setTargetCgpa] = useState(4.5);
  const [upcomingUnits, setUpcomingUnits] = useState(21);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as SemesterBlock[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSemesters(parsed);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(semesters));
    } catch {
      // ignore quota errors
    }
  }, [semesters, hydrated]);

  const cumulative = useMemo(() => {
    const allCourses = semesters.flatMap((s) => s.courses);
    return calcStats(allCourses);
  }, [semesters]);

  const requiredGpa = useMemo(() => {
    const nextU = Math.max(0, Number(upcomingUnits) || 0);
    if (nextU <= 0) return null;
    const totalTargetPoints = targetCgpa * (cumulative.units + nextU);
    return (totalTargetPoints - cumulative.points) / nextU;
  }, [cumulative, targetCgpa, upcomingUnits]);

  const addSemester = () => {
    const idx = semesters.length + 1;
    const levelGuess = Math.min(500, 100 + Math.floor((idx - 1) / 2) * 100);
    const termGuess = idx % 2 === 1 ? "First Semester" : "Second Semester";
    setSemesters((prev) => [
      ...prev,
      {
        id: uid("sem"),
        label: `${levelGuess} Level - ${termGuess}`,
        courses: [{ id: uid("c"), code: "", units: 3, grade: "A" }],
      },
    ]);
  };

  const removeSemester = (semId: string) => {
    setSemesters((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== semId) : prev));
  };

  const updateSemesterLabel = (semId: string, label: string) => {
    setSemesters((prev) => prev.map((s) => (s.id === semId ? { ...s, label } : s)));
  };

  const addCourse = (semId: string) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semId
          ? { ...s, courses: [...s.courses, { id: uid("c"), code: "", units: 3, grade: "A" }] }
          : s
      )
    );
  };

  const updateCourse = (semId: string, courseId: string, patch: Partial<CourseRow>) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semId
          ? {
              ...s,
              courses: s.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c)),
            }
          : s
      )
    );
  };

  const removeCourse = (semId: string, courseId: string) => {
    setSemesters((prev) =>
      prev.map((s) =>
        s.id === semId
          ? { ...s, courses: s.courses.filter((c) => c.id !== courseId) }
          : s
      )
    );
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/app/tools"
            className="inline-flex items-center gap-1 font-mono-code text-[11px] uppercase tracking-wider mb-2 hover:underline"
            style={{ color: "var(--ink-muted)" }}
          >
            <ArrowLeft className="w-3 h-3" /> All Tools
          </Link>
          <h1 className="font-serif-editorial text-3xl font-semibold">CGPA Calculator</h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            FUT Minna grading scale (A=5, B=4, C=3, D=2, E=1, F=0). Saved automatically
            on this device.
          </p>
        </div>
        <div className="flex items-center gap-2 print:hidden">
          <button type="button" onClick={() => window.print()} className="btn-outline text-xs">
            <Printer className="w-3.5 h-3.5" /> Print Summary
          </button>
          <button type="button" onClick={addSemester} className="btn-ink text-xs">
            <Plus className="w-3.5 h-3.5" /> Add Semester
          </button>
        </div>
      </div>

      {/* Cumulative Summary Card */}
      <div className="surface-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div
            className="font-mono-code text-xs uppercase tracking-wider"
            style={{ color: "var(--ink-muted)" }}
          >
            Cumulative CGPA ({semesters.length}{" "}
            {semesters.length === 1 ? "Semester" : "Semesters"})
          </div>
          <div className="font-mono-code text-4xl font-bold mt-1" style={{ color: "var(--sage)" }}>
            {cumulative.gpa.toFixed(2)} / 5.00
          </div>
        </div>
        <div className="sm:text-right">
          <div className="font-semibold text-base">{getStanding(cumulative.gpa)}</div>
          <div className="font-mono-code text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {cumulative.points} Quality Points · {cumulative.units} Total Units
          </div>
        </div>
      </div>

      {/* Semester Blocks */}
      <div className="space-y-4">
        {semesters.map((sem) => {
          const stats = calcStats(sem.courses);
          return (
            <div key={sem.id} className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3" style={{ borderBottom: "1px solid var(--paper-ruled)" }}>
                <input
                  className="field-input max-w-xs font-semibold"
                  value={sem.label}
                  onChange={(e) => updateSemesterLabel(sem.id, e.target.value)}
                  aria-label="Semester name"
                />
                <div className="flex items-center gap-3">
                  <span className="font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
                    GPA:{" "}
                    <strong style={{ color: "var(--ink)" }}>{stats.gpa.toFixed(2)}</strong> ·{" "}
                    {stats.units} Units
                  </span>
                  {semesters.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSemester(sem.id)}
                      className="p-1.5 cursor-pointer print:hidden"
                      style={{ color: "var(--red)" }}
                      title="Remove semester"
                      aria-label="Remove semester"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div
                  className="grid grid-cols-12 gap-2 font-mono-code text-[10px] uppercase tracking-wider px-1"
                  style={{ color: "var(--ink-muted)" }}
                >
                  <span className="col-span-5">Course Code</span>
                  <span className="col-span-3">Units</span>
                  <span className="col-span-3">Grade</span>
                  <span className="col-span-1" />
                </div>

                {sem.courses.map((row) => (
                  <div key={row.id} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      className="field-input col-span-5"
                      placeholder="e.g. MTH 101"
                      value={row.code}
                      onChange={(e) =>
                        updateCourse(sem.id, row.id, { code: e.target.value })
                      }
                    />
                    <input
                      type="number"
                      min={1}
                      max={6}
                      className="field-input col-span-3 font-mono-code"
                      value={row.units}
                      onChange={(e) =>
                        updateCourse(sem.id, row.id, { units: Number(e.target.value) })
                      }
                    />
                    <select
                      className="field-input col-span-3 font-mono-code"
                      value={row.grade}
                      onChange={(e) =>
                        updateCourse(sem.id, row.id, { grade: e.target.value })
                      }
                    >
                      {Object.keys(GRADE_POINTS).map((g) => (
                        <option key={g} value={g}>
                          {g} ({GRADE_POINTS[g]})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => removeCourse(sem.id, row.id)}
                      className="col-span-1 p-2 flex justify-center cursor-pointer print:hidden"
                      style={{ color: "var(--red)" }}
                      aria-label="Remove course"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => addCourse(sem.id)}
                className="btn-outline text-xs print:hidden"
              >
                <Plus className="w-3.5 h-3.5" /> Add Course
              </button>
            </div>
          );
        })}
      </div>

      {/* Target GPA Reverse Planner */}
      <div className="surface-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Target className="w-4 h-4" style={{ color: "var(--sage)" }} />
          <h2 className="font-serif-editorial text-xl font-semibold">
            Target GPA Reverse Planner
          </h2>
        </div>
        <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
          Find out the exact semester GPA you need next semester to reach your target
          standing based on your saved transcript above.
        </p>

        <div className="flex flex-wrap gap-2">
          {TARGET_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => setTargetCgpa(preset.value)}
              className="px-2.5 py-1 rounded-xs font-mono-code text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor:
                  Math.abs(targetCgpa - preset.value) < 0.001
                    ? "var(--ink)"
                    : "var(--paper)",
                color:
                  Math.abs(targetCgpa - preset.value) < 0.001
                    ? "var(--paper)"
                    : "var(--ink-soft)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {preset.label} ({preset.value.toFixed(2)})
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="field-label">Target CGPA</label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="5"
              className="field-input font-mono-code"
              value={targetCgpa}
              onChange={(e) => setTargetCgpa(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="field-label">Next Semester Units</label>
            <input
              type="number"
              min="1"
              max="35"
              className="field-input font-mono-code"
              value={upcomingUnits}
              onChange={(e) => setUpcomingUnits(Number(e.target.value))}
            />
          </div>
        </div>

        <div className="surface-inset p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Required Next Semester GPA
            </div>
            <div
              className="font-mono-code text-2xl font-bold mt-0.5"
              style={{
                color:
                  requiredGpa === null
                    ? "var(--ink-muted)"
                    : requiredGpa > 5
                    ? "var(--red)"
                    : requiredGpa <= 0
                    ? "var(--sage)"
                    : "var(--ink)",
              }}
            >
              {requiredGpa === null
                ? "--"
                : requiredGpa <= 0
                ? "Already Secured"
                : `${requiredGpa.toFixed(2)} / 5.00`}
            </div>
          </div>
          <div className="text-xs max-w-sm" style={{ color: "var(--ink-muted)" }}>
            {requiredGpa === null
              ? "Enter your upcoming credit units."
              : requiredGpa > 5
              ? "Exceeds 5.00 in a single semester. Plan across two or more semesters to reach this target steadily."
              : requiredGpa <= 0
              ? "Your current cumulative points already meet this target for the units entered."
              : `Aiming for ${requiredGpa.toFixed(2)} across ${upcomingUnits} units brings your overall CGPA to ${targetCgpa.toFixed(2)}.`}
          </div>
        </div>
      </div>
    </div>
  );
}
