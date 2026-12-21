"use client";

import React, { useEffect, useState } from "react";
import { FileText, Timer, TrendingUp } from "lucide-react";

const START_SECONDS = 25 * 60;

function formatTime(total: number) {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `00:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function HeroVisual() {
  const [seconds, setSeconds] = useState(START_SECONDS - 1);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(12);
  const [activeOption, setActiveOption] = useState(2);

  useEffect(() => {
    const id = setInterval(() => {
      setSeconds((s) => (s <= 0 ? START_SECONDS - 1 : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setScore((v) => (v >= 78 ? 0 : v + 1));
    }, 60);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setAnswered((a) => (a >= 40 ? 12 : a + 1));
      setActiveOption((o) => (o + 1) % 4);
    }, 2200);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative h-[340px] md:h-[400px] w-full max-w-md mx-auto" aria-hidden="true">
      {/* Past question card */}
      <div
        className="surface-card absolute left-0 top-2 w-64 p-4 anim-float-slow"
        style={{ animationDelay: "0s" }}
      >
        <div className="flex items-center gap-2 mb-2">
          <span
            className="w-7 h-7 rounded-xs inline-flex items-center justify-center"
            style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
          >
            <FileText className="w-3.5 h-3.5" />
          </span>
          <div className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
            Past Question
          </div>
        </div>
        <div className="font-semibold text-sm">MTH 101 · 2024/2025</div>
        <div className="text-xs mt-1 leading-relaxed" style={{ color: "var(--ink-soft)" }}>
          Q3. Evaluate the limit of (x² − 4)/(x − 2) as x → 2.
        </div>
        <div className="mt-3 flex gap-1.5">
          {["A", "B", "C", "D"].map((o, i) => (
            <span
              key={o}
              className="font-mono-code text-[11px] w-7 h-7 rounded-xs inline-flex items-center justify-center transition-colors duration-500"
              style={{
                border: "1px solid var(--paper-ruled)",
                backgroundColor: i === activeOption ? "var(--sage)" : "var(--paper)",
                color: i === activeOption ? "var(--paper-bright)" : "var(--ink-soft)",
              }}
            >
              {o}
            </span>
          ))}
        </div>
      </div>

      {/* Live CBT timer card */}
      <div
        className="surface-card absolute right-0 top-28 md:top-32 w-56 p-4 anim-float"
        style={{ animationDelay: "0.8s" }}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4" style={{ color: "var(--amber)" }} />
            <span className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
              CBT Mock
            </span>
          </div>
          <span className="flex items-center gap-1 font-mono-code text-[10px]" style={{ color: "var(--red)" }}>
            <span className="w-1.5 h-1.5 rounded-full anim-pulse-dot" style={{ backgroundColor: "var(--red)" }} />
            LIVE
          </span>
        </div>
        <div className="font-mono-code text-2xl font-semibold tabular-nums">{formatTime(seconds)}</div>
        <div className="text-[11px] mt-1 font-mono-code" style={{ color: "var(--ink-muted)" }}>
          {answered} / 40 answered
        </div>
        <div className="mt-2 h-1.5 rounded-xs overflow-hidden" style={{ backgroundColor: "var(--paper-darker)" }}>
          <div
            className="h-full transition-all duration-700"
            style={{ width: `${(answered / 40) * 100}%`, backgroundColor: "var(--amber)" }}
          />
        </div>
      </div>

      {/* Score card */}
      <div
        className="surface-card absolute left-8 md:left-10 bottom-0 w-52 p-4 anim-float-fast"
        style={{ animationDelay: "1.6s" }}
      >
        <div className="flex items-center gap-2 mb-1">
          <TrendingUp className="w-4 h-4" style={{ color: "var(--sage)" }} />
          <span className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
            Your Score
          </span>
        </div>
        <div className="font-serif-editorial text-3xl font-semibold tabular-nums" style={{ color: "var(--sage)" }}>
          {score}%
        </div>
        <div className="mt-2 h-1.5 rounded-xs overflow-hidden" style={{ backgroundColor: "var(--paper-darker)" }}>
          <div className="h-full" style={{ width: `${score}%`, backgroundColor: "var(--sage)" }} />
        </div>
      </div>
    </div>
  );
}
