"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  Clock,
  FileText,
  Layers,
  Timer,
} from "lucide-react";

const FACES = [
  { num: "01", label: "Library", sub: "PDFs", cls: "cube-front", href: "/app/materials", icon: FileText, accent: "var(--sage)" },
  { num: "02", label: "CBT", sub: "Mocks", cls: "cube-back", href: "/app/cbt", icon: Clock, accent: "var(--amber)" },
  { num: "03", label: "Recall", sub: "Cards", cls: "cube-right", href: "/app/tools/flashcards", icon: Layers, accent: "var(--sage)" },
  { num: "04", label: "Planner", sub: "Exams", cls: "cube-left", href: "/app/tools/planner", icon: CalendarClock, accent: "var(--amber)" },
  { num: "05", label: "CGPA", sub: "Grades", cls: "cube-top", href: "/app/tools/cgpa", icon: BarChart3, accent: "var(--sage)" },
  { num: "06", label: "Focus", sub: "Sprint", cls: "cube-bottom", href: "/app/tools/pomodoro", icon: Timer, accent: "var(--amber)" },
];

/**
 * Pure CSS 3D isometric study prism with refined editorial faces,
 * natural perspective (1100px), drag-to-orbit on desktop, and click-to-open.
 */
export function StudyCube({ size = 104 }: { size?: number }) {
  const router = useRouter();
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; x: number; y: number; moved: boolean } | null>(null);
  const finePointer = useRef(false);

  useEffect(() => {
    finePointer.current =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!finePointer.current) return;
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      const base = drag || { x: -22, y: -32 };
      start.current = { px: e.clientX, py: e.clientY, x: base.x, y: base.y, moved: false };
      setDrag(base);
    },
    [drag]
  );

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.px;
    const dy = e.clientY - start.current.py;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      start.current.moved = true;
    }
    setDrag({
      x: Math.max(-75, Math.min(75, start.current.x - dy * 0.55)),
      y: start.current.y + dx * 0.55,
    });
  }, []);

  const onPointerUp = useCallback(() => {
    start.current = null;
  }, []);

  const handleFaceClick = (href: string) => {
    if (start.current?.moved) return;
    router.push(href);
  };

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
      title="Drag to orbit · Click a face to open · Double-click to reset"
    >
      <div
        className={`study-cube ${drag ? "is-dragging" : ""}`}
        style={
          drag
            ? { transform: `rotateX(${drag.x}deg) rotateY(${drag.y}deg)` }
            : undefined
        }
      >
        {FACES.map((f) => {
          const Icon = f.icon;
          return (
            <button
              key={f.num}
              type="button"
              onClick={() => handleFaceClick(f.href)}
              className={`study-cube-face ${f.cls}`}
              aria-label={`Open ${f.label}`}
            >
              <span
                className="study-cube-bar"
                style={{ backgroundColor: f.accent }}
              />
              <span className="w-full flex items-center justify-between px-2.5 pt-2">
                <span
                  className="font-mono-code text-[8px] font-semibold tracking-widest"
                  style={{ color: "var(--ink-faint)" }}
                >
                  {f.num}
                </span>
                <Icon className="w-3.5 h-3.5" style={{ color: f.accent }} />
              </span>
              <span className="flex-1 flex flex-col items-center justify-center px-2 pb-2">
                <span className="font-serif-editorial text-sm font-semibold leading-tight">
                  {f.label}
                </span>
                <span
                  className="font-mono-code text-[8px] uppercase tracking-widest mt-0.5"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {f.sub}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="study-cube-shadow" />
    </div>
  );
}
