"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

const FACES = [
  { label: "PDFs", sub: "Course Files", cls: "cube-front" },
  { label: "CBT", sub: "Timed Mocks", cls: "cube-back" },
  { label: "Flashcards", sub: "Active Recall", cls: "cube-right" },
  { label: "Planner", sub: "Exam Countdown", cls: "cube-left" },
  { label: "CGPA", sub: "Grade Tracker", cls: "cube-top" },
  { label: "Focus", sub: "Pomodoro", cls: "cube-bottom" },
];

/**
 * Pure CSS 3D rotating study cube (no WebGL).
 * Auto-rotates via CSS keyframes; pauses on hover; drag-to-spin on desktop.
 */
export function StudyCube({ size = 112 }: { size?: number }) {
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const finePointer = useRef(false);

  useEffect(() => {
    finePointer.current =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!finePointer.current) return;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      const base = drag || { x: -18, y: 32 };
      start.current = { px: e.clientX, py: e.clientY, x: base.x, y: base.y };
      setDrag(base);
    },
    [drag]
  );

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.px;
    const dy = e.clientY - start.current.py;
    setDrag({
      x: Math.max(-80, Math.min(80, start.current.x - dy * 0.6)),
      y: start.current.y + dx * 0.6,
    });
  }, []);

  const onPointerUp = useCallback(() => {
    start.current = null;
  }, []);

  const half = size / 2;

  return (
    <div
      className="study-cube-scene select-none"
      style={{ width: size, height: size, ["--cube-half" as string]: `${half}px` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => setDrag(null)}
      aria-hidden="true"
      title="Drag to spin. Double-click to resume auto-rotate."
    >
      <div
        className={`study-cube ${drag ? "is-dragging" : ""}`}
        style={
          drag
            ? { transform: `rotateX(${drag.x}deg) rotateY(${drag.y}deg)` }
            : undefined
        }
      >
        {FACES.map((f) => (
          <div key={f.label} className={`study-cube-face ${f.cls}`}>
            <span className="font-serif-editorial text-base font-semibold leading-none">
              {f.label}
            </span>
            <span
              className="font-mono-code text-[9px] uppercase tracking-wider mt-1"
              style={{ color: "var(--ink-muted)" }}
            >
              {f.sub}
            </span>
          </div>
        ))}
      </div>
      <div className="study-cube-shadow" />
    </div>
  );
}
