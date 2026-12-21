"use client";

import React, { useState } from "react";
import { Plus, Trash2 } from "lucide-react";

const GRADE_POINTS: Record<string, number> = { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 };

interface CourseRow {
  code: string;
  units: number;
  grade: string;
}

export default function CGPAPage() {
  const [rows, setRows] = useState<CourseRow[]>([
    { code: "MTH 101", units: 3, grade: "A" },
    { code: "PHY 101", units: 3, grade: "B" },
    { code: "CHM 101", units: 3, grade: "A" },
  ]);

  const totalUnits = rows.reduce((s, r) => s + (Number(r.units) || 0), 0);
  const totalPoints = rows.reduce((s, r) => s + (Number(r.units) || 0) * (GRADE_POINTS[r.grade] ?? 0), 0);
  const cgpa = totalUnits > 0 ? totalPoints / totalUnits : 0;

  const standing =
    cgpa >= 4.5
      ? "First Class Honours"
      : cgpa >= 3.5
      ? "Second Class Upper (2:1)"
      : cgpa >= 2.4
      ? "Second Class Lower (2:2)"
      : cgpa >= 1.5
      ? "Third Class"
      : "Pass / Probation";

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-serif-editorial text-3xl font-semibold">5.0 Nigerian CGPA Calculator</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          FUT Minna grading scale (A=5, B=4, C=3, D=2, E=1, F=0).
        </p>
      </div>

      <div className="surface-card p-6 space-y-4">
        {rows.map((row, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-2 items-center">
            <input
              className="field-input col-span-5"
              placeholder="Course code"
              value={row.code}
              onChange={(e) =>
                setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, code: e.target.value } : r)))
              }
            />
            <input
              type="number"
              min={1}
              max={6}
              className="field-input col-span-3"
              value={row.units}
              onChange={(e) =>
                setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, units: Number(e.target.value) } : r)))
              }
            />
            <select
              className="field-input col-span-3"
              value={row.grade}
              onChange={(e) =>
                setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, grade: e.target.value } : r)))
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
              onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
              className="col-span-1 p-2 flex justify-center cursor-pointer"
              style={{ color: "var(--red)" }}
              aria-label="Remove course"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, { code: "", units: 3, grade: "A" }])}
          className="btn-outline text-xs"
        >
          <Plus className="w-3.5 h-3.5" /> Add Course
        </button>
      </div>

      <div className="surface-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono-code text-xs uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
            Projected CGPA
          </div>
          <div className="font-mono-code text-4xl font-bold mt-1" style={{ color: "var(--sage)" }}>
            {cgpa.toFixed(2)} / 5.00
          </div>
        </div>
        <div className="text-right">
          <div className="font-semibold text-base">{standing}</div>
          <div className="font-mono-code text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {totalPoints} Quality Points · {totalUnits} Units
          </div>
        </div>
      </div>
    </div>
  );
}
