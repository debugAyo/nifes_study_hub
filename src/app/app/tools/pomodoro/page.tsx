"use client";

import React, { useEffect, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";

const MODES = {
  work: { label: "Focus Sprint", mins: 25 },
  shortBreak: { label: "Short Break", mins: 5 },
  longBreak: { label: "Long Break", mins: 15 },
} as const;

type ModeKey = keyof typeof MODES;

export default function PomodoroPage() {
  const [mode, setMode] = useState<ModeKey>("work");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [task, setTask] = useState("");
  const [sessionsDone, setSessionsDone] = useState(0);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          if (mode === "work") setSessionsDone((n) => n + 1);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, mode]);

  const switchMode = (m: ModeKey) => {
    setRunning(false);
    setMode(m);
    setSecondsLeft(MODES[m].mins * 60);
  };

  const totalSecs = MODES[mode].mins * 60;
  const pct = (secondsLeft / totalSecs) * 100;
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="font-serif-editorial text-3xl font-semibold">Pomodoro Focus Timer</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Stay laser-focused during study sessions with structured sprints and breaks.
        </p>
      </div>

      <div className="flex justify-center gap-2 flex-wrap">
        {(Object.keys(MODES) as ModeKey[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => switchMode(k)}
            className={mode === k ? "btn-ink" : "btn-outline"}
          >
            {MODES[k].label} ({MODES[k].mins}m)
          </button>
        ))}
      </div>

      <div className="surface-card p-8 text-center space-y-6">
        <div className="font-mono-code text-6xl font-bold tracking-tight">
          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
        </div>

        <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: "var(--paper-darker)" }}>
          <div className="h-full transition-all" style={{ width: `${pct}%`, backgroundColor: "var(--sage)" }} />
        </div>

        <input
          className="field-input text-center"
          placeholder="What are you studying right now? (e.g. MEE 201 Fluid Mechanics)"
          value={task}
          onChange={(e) => setTask(e.target.value)}
        />

        <div className="flex justify-center gap-3">
          <button type="button" onClick={() => setRunning((r) => !r)} className="btn-ink px-6">
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? "Pause" : "Start Focus"}
          </button>
          <button type="button" onClick={() => switchMode(mode)} className="btn-outline">
            <RotateCcw className="w-4 h-4" /> Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 text-center">
        <div className="surface-card p-4">
          <div className="font-mono-code text-2xl font-bold">{sessionsDone}</div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>Focus Blocks Completed</div>
        </div>
        <div className="surface-card p-4">
          <div className="font-mono-code text-2xl font-bold">{sessionsDone * 25} mins</div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>Total Focused Time</div>
        </div>
      </div>
    </div>
  );
}
