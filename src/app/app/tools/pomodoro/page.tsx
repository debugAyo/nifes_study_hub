"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { ProgressRing } from "@/components/motion/ProgressRing";

const MODES = {
  work: { label: "Focus Sprint", mins: 25 },
  shortBreak: { label: "Short Break", mins: 5 },
  longBreak: { label: "Long Break", mins: 15 },
} as const;

type ModeKey = keyof typeof MODES;
type SoundKey = "off" | "rain" | "brown";

const SOUNDS: Array<{ key: SoundKey; label: string }> = [
  { key: "off", label: "Off" },
  { key: "rain", label: "Soft Rain" },
  { key: "brown", label: "Brown Noise" },
];

const STORAGE_KEY = "nifes_pomodoro_stats_v1";

function playCompletionBell() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.25);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1400);
  } catch {
    // ignore audio block
  }
}

export default function PomodoroPage() {
  const [mode, setMode] = useState<ModeKey>("work");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [task, setTask] = useState("");
  const [sessionsDone, setSessionsDone] = useState(0);
  const [sound, setSound] = useState<SoundKey>("off");

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { date?: string; sessions?: number };
        const today = new Date().toISOString().slice(0, 10);
        if (parsed.date === today && typeof parsed.sessions === "number") {
          setSessionsDone(parsed.sessions);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ date: today, sessions: sessionsDone })
      );
    } catch {
      // ignore
    }
  }, [sessionsDone]);

  // Synthesized ambient soundscape (zero bandwidth, offline-ready)
  useEffect(() => {
    const stopAudio = () => {
      try {
        sourceRef.current?.stop();
      } catch {
        // ignore
      }
      sourceRef.current = null;
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };

    if (sound === "off" || !running) {
      stopAudio();
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      if (sound === "brown") {
        let lastOut = 0.0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
          data[i] *= 1.8;
        }
      } else {
        // Soft filtered pink-ish rain texture
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = (b0 + b1 + b2 + white * 0.03) * 0.9;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = sound === "brown" ? 280 : 1100;

      const gain = ctx.createGain();
      gain.gain.value = sound === "brown" ? 0.14 : 0.1;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      audioCtxRef.current = ctx;
      sourceRef.current = source;
    } catch {
      // ignore audio restrictions
    }

    return stopAudio;
  }, [sound, running]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          playCompletionBell();
          if (mode === "work") {
            setSessionsDone((n) => n + 1);
            // Log activity gently into study streak
            fetch("/api/activity", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                kind: "course",
                title: task.trim() || "Focus Sprint (25m)",
                course: "Pomodoro Focus",
                level: "100",
                badge: "25m",
              }),
            }).catch(() => {});
          }
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, mode, task]);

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
        <Link
          href="/app/tools"
          className="inline-flex items-center gap-1 font-mono-code text-[11px] uppercase tracking-wider mb-2 hover:underline"
          style={{ color: "var(--ink-muted)" }}
        >
          <ArrowLeft className="w-3 h-3" /> All Tools
        </Link>
        <h1 className="font-serif-editorial text-3xl font-semibold">Pomodoro Focus</h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Stay focused during study sprints with structured breaks, ambient audio, and
          automatic session logging.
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
        <div className="flex justify-center">
          <div className={running ? "anim-breathe" : ""}>
            <ProgressRing
              percent={pct}
              size={232}
              stroke={10}
              color={mode === "work" ? "var(--sage)" : "var(--amber)"}
            >
              <div className="flex flex-col items-center">
                <div className="font-mono-code text-5xl font-bold tracking-tight">
                  {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
                </div>
                <div
                  className="font-mono-code text-[11px] uppercase tracking-wider mt-1"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {MODES[mode].label}
                </div>
              </div>
            </ProgressRing>
          </div>
        </div>

        <input
          className="field-input text-center"
          placeholder="Session intention (e.g. Finish 15 MTH 101 questions)"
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

        {/* Ambient Sound Toggle */}
        <div
          className="pt-4 flex flex-wrap items-center justify-center gap-2"
          style={{ borderTop: "1px solid var(--paper-ruled)" }}
        >
          <span
            className="inline-flex items-center gap-1.5 font-mono-code text-[11px] uppercase tracking-wider mr-1"
            style={{ color: "var(--ink-muted)" }}
          >
            {sound === "off" ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            Ambient Audio
          </span>
          {SOUNDS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setSound(opt.key)}
              className="px-2.5 py-1 rounded-xs font-mono-code text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: sound === opt.key ? "var(--sage-light)" : "var(--paper)",
                color: sound === opt.key ? "var(--sage)" : "var(--ink-soft)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 text-center">
        <div className="surface-card p-4">
          <div className="font-mono-code text-2xl font-bold">{sessionsDone}</div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Completed Today
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="font-mono-code text-2xl font-bold">{sessionsDone * 25} mins</div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Focused Time Today
          </div>
        </div>
      </div>
    </div>
  );
}
