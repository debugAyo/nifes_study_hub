"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ProgressRing } from "@/components/motion/ProgressRing";

type ModeKey = "work" | "shortBreak" | "longBreak";
type PresetKey = "classic" | "exam" | "deep" | "custom";
type SoundKey = "off" | "rain" | "brown" | "white" | "hum";

interface PresetConfig {
  label: string;
  sub: string;
  work: number;
  shortBreak: number;
  longBreak: number;
}

const PRESETS: Record<Exclude<PresetKey, "custom">, PresetConfig> = {
  classic: { label: "Classic", sub: "25 / 5", work: 25, shortBreak: 5, longBreak: 15 },
  exam: { label: "Exam Sprint", sub: "45 / 10", work: 45, shortBreak: 10, longBreak: 20 },
  deep: { label: "Deep Work", sub: "50 / 10", work: 50, shortBreak: 10, longBreak: 20 },
};

const SOUNDS: Array<{ key: SoundKey; label: string }> = [
  { key: "off", label: "Off" },
  { key: "rain", label: "Soft Rain" },
  { key: "brown", label: "Brown Noise" },
  { key: "white", label: "White Noise" },
  { key: "hum", label: "Deep Hum" },
];

const COURSE_TAGS = [
  "General Study",
  "CHM 101",
  "MTH 101",
  "PHY 101",
  "PHY 113",
  "GST 110",
  "EET 111",
  "MCE 101",
  "GET 101",
];

interface FocusTask {
  id: string;
  text: string;
  done: boolean;
}

interface FocusLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string;
  course: string;
  mins: number;
  note: string;
}

const TASKS_STORAGE_KEY = "nifes_pomodoro_tasks_v1";
const LOGS_STORAGE_KEY = "nifes_pomodoro_logs_v1";

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function playCompletionBell() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.3);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // ignore audio block
  }
}

export default function PomodoroPage() {
  const [preset, setPreset] = useState<PresetKey>("classic");
  const [customMins, setCustomMins] = useState({ work: 30, shortBreak: 5, longBreak: 15 });
  const [mode, setMode] = useState<ModeKey>("work");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [autoStartBreak, setAutoStartBreak] = useState(false);
  const [cycleCount, setCycleCount] = useState(0); // 0..3 inside 4-sprint cycle
  const [fullscreenMode, setFullscreenMode] = useState(false);

  const [courseTag, setCourseTag] = useState("General Study");
  const [taskInput, setTaskInput] = useState("");
  const [tasks, setTasks] = useState<FocusTask[]>([]);
  const [logs, setLogs] = useState<FocusLogEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Offline Web Audio Sound Mixer
  const [sound, setSound] = useState<SoundKey>("off");
  const [volume, setVolume] = useState(55); // 0..100
  const [previewAudio, setPreviewAudio] = useState(false);

  // Live fellowship presence
  const [activeScholars, setActiveScholars] = useState<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const stopNodesRef = useRef<Array<() => void>>([]);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const activeConfig = useMemo(() => {
    if (preset === "custom") return customMins;
    const p = PRESETS[preset];
    return { work: p.work, shortBreak: p.shortBreak, longBreak: p.longBreak };
  }, [preset, customMins]);

  const modeMins = activeConfig[mode];
  const totalSecs = Math.max(60, modeMins * 60);

  // Load persisted tasks & focus logs
  useEffect(() => {
    try {
      const savedTasks = window.localStorage.getItem(TASKS_STORAGE_KEY);
      if (savedTasks) {
        const parsed = JSON.parse(savedTasks) as FocusTask[];
        if (Array.isArray(parsed)) setTasks(parsed);
      }
      const savedLogs = window.localStorage.getItem(LOGS_STORAGE_KEY);
      if (savedLogs) {
        const parsed = JSON.parse(savedLogs) as FocusLogEntry[];
        if (Array.isArray(parsed)) setLogs(parsed);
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
      window.localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
      window.localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, 60)));
    } catch {
      // ignore
    }
  }, [tasks, logs, hydrated]);

  // Initial & periodic presence check
  useEffect(() => {
    let active = true;
    const fetchPresence = () => {
      fetch("/api/focus-presence", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (active && typeof j?.activeCount === "number") {
            setActiveScholars(j.activeCount);
          }
        })
        .catch(() => {});
    };
    fetchPresence();
    const id = setInterval(fetchPresence, 60_000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  // Heartbeat while actively focusing
  useEffect(() => {
    if (!running || mode !== "work") return;
    const sendPing = (isActive: boolean) => {
      fetch("/api/focus-presence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: isActive }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (typeof j?.activeCount === "number") setActiveScholars(j.activeCount);
        })
        .catch(() => {});
    };
    sendPing(true);
    const id = setInterval(() => sendPing(true), 60_000);
    return () => {
      clearInterval(id);
      sendPing(false);
    };
  }, [running, mode]);

  // Escape exits fullscreen focus mode
  useEffect(() => {
    if (!fullscreenMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreenMode]);

  // Live browser tab title countdown
  useEffect(() => {
    const prevTitle = document.title;
    if (running) {
      const m = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
      const s = String(secondsLeft % 60).padStart(2, "0");
      const lbl = mode === "work" ? "Focus" : "Break";
      document.title = `${m}:${s} · ${lbl} — NIFES Study Hub`;
    } else {
      document.title = "Pomodoro Focus — NIFES Study Hub";
    }
    return () => {
      document.title = prevTitle;
    };
  }, [running, secondsLeft, mode]);

  // Screen Wake Lock while running so phone screen doesn't sleep mid-sprint
  useEffect(() => {
    const releaseLock = () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
    if (!running) {
      releaseLock();
      return;
    }
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    if (nav.wakeLock?.request) {
      nav.wakeLock
        .request("screen")
        .then((lock) => {
          wakeLockRef.current = lock;
        })
        .catch(() => {});
    }
    return releaseLock;
  }, [running]);

  // Smooth volume updates without restarting audio nodes
  useEffect(() => {
    if (gainRef.current && audioCtxRef.current) {
      const baseScale = sound === "hum" ? 0.08 : sound === "white" ? 0.12 : 0.22;
      const target = (volume / 100) * baseScale;
      gainRef.current.gain.setTargetAtTime(target, audioCtxRef.current.currentTime, 0.06);
    }
  }, [volume, sound]);

  // Synthesized offline ambient soundscape (Web Audio API)
  const shouldPlayAudio = sound !== "off" && (running || previewAudio);

  useEffect(() => {
    const stopAudio = () => {
      for (const fn of stopNodesRef.current) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
      stopNodesRef.current = [];
      gainRef.current = null;
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };

    if (!shouldPlayAudio) {
      stopAudio();
      return;
    }

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      const baseScale = sound === "hum" ? 0.08 : sound === "white" ? 0.12 : 0.22;
      masterGain.gain.value = (volume / 100) * baseScale;
      masterGain.connect(ctx.destination);

      if (sound === "hum") {
        // Gentle harmonic focus drone (110 Hz + 165 Hz)
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        osc1.type = "sine";
        osc2.type = "triangle";
        osc1.frequency.value = 110;
        osc2.frequency.value = 165;
        filter.type = "lowpass";
        filter.frequency.value = 260;

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(masterGain);
        osc1.start();
        osc2.start();
        stopNodesRef.current = [() => osc1.stop(), () => osc2.stop()];
      } else {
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
        } else if (sound === "white") {
          for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * 0.65;
          }
        } else {
          // Soft filtered pink-ish rain texture
          let b0 = 0;
          let b1 = 0;
          let b2 = 0;
          for (let i = 0; i < bufferSize; i++) {
            const white = Math.random() * 2 - 1;
            b0 = 0.997 * b0 + white * 0.029;
            b1 = 0.985 * b1 + white * 0.032;
            b2 = 0.95 * b2 + white * 0.048;
            data[i] = (b0 + b1 + b2 + white * 0.03) * 0.9;
          }
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = sound === "brown" ? 280 : sound === "white" ? 2200 : 1100;

        source.connect(filter);
        filter.connect(masterGain);
        source.start();
        stopNodesRef.current = [() => source.stop()];
      }

      audioCtxRef.current = ctx;
      gainRef.current = masterGain;
    } catch {
      // ignore audio restrictions
    }

    return stopAudio;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound, shouldPlayAudio]);

  const handleSprintComplete = useCallback(() => {
    playCompletionBell();
    if (mode === "work") {
      const completedMins = activeConfig.work;
      const activeTaskText = tasks.find((t) => !t.done)?.text || `${completedMins}m Focus Sprint`;
      const entry: FocusLogEntry = {
        id: `fl-${Date.now().toString(36)}`,
        date: todayKey(),
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        course: courseTag,
        mins: completedMins,
        note: activeTaskText,
      };
      setLogs((prev) => [entry, ...prev]);

      // Log to Dashboard Study Streak
      fetch("/api/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "course",
          title: `${activeTaskText} (${completedMins}m)`,
          course: courseTag,
          level: "100",
          badge: `${completedMins}m`,
        }),
      }).catch(() => {});

      const nextCycle = (cycleCount + 1) % 4;
      setCycleCount(nextCycle);
      const nextMode: ModeKey = nextCycle === 0 ? "longBreak" : "shortBreak";
      setMode(nextMode);
      setSecondsLeft(activeConfig[nextMode] * 60);
      setRunning(autoStartBreak);
    } else {
      setMode("work");
      setSecondsLeft(activeConfig.work * 60);
      setRunning(false);
    }
  }, [mode, activeConfig, tasks, courseTag, cycleCount, autoStartBreak]);

  // Countdown tick
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setTimeout(() => handleSprintComplete(), 0);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, handleSprintComplete]);

  const selectPreset = (next: PresetKey) => {
    setRunning(false);
    setPreset(next);
    const cfg = next === "custom" ? customMins : PRESETS[next];
    setMode("work");
    setSecondsLeft(cfg.work * 60);
  };

  const switchMode = (m: ModeKey) => {
    setRunning(false);
    setMode(m);
    setSecondsLeft(activeConfig[m] * 60);
  };

  const updateCustomMin = (field: ModeKey, raw: number) => {
    const val = Math.max(1, Math.min(180, Math.round(raw || 1)));
    const next = { ...customMins, [field]: val };
    setCustomMins(next);
    if (preset === "custom" && mode === field && !running) {
      setSecondsLeft(val * 60);
    }
  };

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = taskInput.trim();
    if (!clean) return;
    setTasks((prev) => [{ id: `t-${Date.now().toString(36)}`, text: clean, done: false }, ...prev]);
    setTaskInput("");
  };

  const today = todayKey();
  const todayLogs = logs.filter((l) => l.date === today);
  const todayMins = todayLogs.reduce((s, l) => s + l.mins, 0);
  const weekCutoff = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const weekMins = logs.filter((l) => l.date >= weekCutoff).reduce((s, l) => s + l.mins, 0);

  const pct = (secondsLeft / totalSecs) * 100;
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const modeLabel =
    mode === "work" ? "Focus Sprint" : mode === "shortBreak" ? "Short Break" : "Long Break";

  const timerStage = (
    <div className="space-y-6 text-center">
      {/* 4-Sprint Cycle Indicator */}
      <div className="flex items-center justify-center gap-2">
        {[0, 1, 2, 3].map((idx) => (
          <span
            key={idx}
            className="h-1.5 w-8 rounded-full transition-colors"
            style={{
              backgroundColor:
                idx < cycleCount
                  ? "var(--sage)"
                  : idx === cycleCount && mode === "work" && running
                  ? "var(--amber)"
                  : "var(--paper-ruled)",
            }}
          />
        ))}
        <span
          className="font-mono-code text-[10px] uppercase tracking-wider ml-1"
          style={{ color: "var(--ink-muted)" }}
        >
          Cycle {cycleCount + 1}/4
        </span>
      </div>

      {/* Circular Ring */}
      <div className="flex justify-center">
        <div className={running ? "anim-breathe" : ""}>
          <ProgressRing
            percent={pct}
            size={fullscreenMode ? 268 : 232}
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
                {modeLabel}
              </div>
              <div
                className="font-mono-code text-[10px] mt-1 px-2 py-0.5 rounded-xs"
                style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
              >
                {courseTag}
              </div>
            </div>
          </ProgressRing>
        </div>
      </div>

      {/* Controls */}
      <div className="flex justify-center gap-3 flex-wrap">
        <button type="button" onClick={() => setRunning((r) => !r)} className="btn-ink px-6">
          {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {running ? "Pause" : "Start Focus"}
        </button>
        <button type="button" onClick={() => switchMode(mode)} className="btn-outline">
          <RotateCcw className="w-4 h-4" /> Reset
        </button>
        <button
          type="button"
          onClick={() => setFullscreenMode((f) => !f)}
          className="btn-outline"
          title={fullscreenMode ? "Exit Focus Mode" : "Distraction-Free Focus Mode"}
        >
          {fullscreenMode ? (
            <>
              <Minimize2 className="w-4 h-4" /> Exit
            </>
          ) : (
            <>
              <Maximize2 className="w-4 h-4" /> Focus Mode
            </>
          )}
        </button>
      </div>

      {/* Offline Ambient Sound Mixer */}
      <div
        className="pt-4 space-y-3"
        style={{ borderTop: "1px solid var(--paper-ruled)" }}
      >
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 font-mono-code text-[11px] uppercase tracking-wider mr-1"
            style={{ color: "var(--ink-muted)" }}
          >
            {sound === "off" ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
            Offline Audio
          </span>
          {SOUNDS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => {
                setSound(opt.key);
                if (opt.key === "off") setPreviewAudio(false);
              }}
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

        {sound !== "off" && (
          <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
            <label className="inline-flex items-center gap-2">
              <span className="font-mono-code text-[11px]" style={{ color: "var(--ink-muted)" }}>
                Volume {volume}%
              </span>
              <input
                type="range"
                min={5}
                max={100}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-28 accent-[var(--sage)]"
              />
            </label>
            {!running && (
              <button
                type="button"
                onClick={() => setPreviewAudio((p) => !p)}
                className="px-2.5 py-1 rounded-xs font-mono-code text-[11px] cursor-pointer"
                style={{
                  backgroundColor: previewAudio ? "var(--amber-light)" : "var(--paper)",
                  color: previewAudio ? "var(--amber)" : "var(--ink-soft)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                {previewAudio ? "Stop Preview" : "Test Sound"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // Distraction-Free Fullscreen Overlay
  if (fullscreenMode) {
    return (
      <div
        className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 overflow-y-auto"
        style={{ backgroundColor: "var(--paper)" }}
      >
        <div className="max-w-lg w-full space-y-6">
          <div className="text-center space-y-1">
            <div
              className="font-mono-code text-[11px] uppercase tracking-widest"
              style={{ color: "var(--sage)" }}
            >
              NIFES Study Hub · Focus Room
            </div>
            {tasks.find((t) => !t.done) && (
              <div className="text-sm font-medium" style={{ color: "var(--ink-soft)" }}>
                Current goal: {tasks.find((t) => !t.done)?.text}
              </div>
            )}
          </div>
          <div className="surface-card p-6 sm:p-8">{timerStage}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 min-w-0">
      {/* Header + Live Presence Pill */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/app/tools"
            className="inline-flex items-center gap-1 font-mono-code text-[11px] uppercase tracking-wider mb-2 hover:underline"
            style={{ color: "var(--ink-muted)" }}
          >
            <ArrowLeft className="w-3 h-3" /> All Tools
          </Link>
          <h1 className="font-serif-editorial text-3xl font-semibold">
            Pomodoro Focus Room
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Flexible study presets, offline synthesized audio, sprint checklists, and
            automatic streak logging.
          </p>
        </div>

        {activeScholars !== null && (
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xs font-mono-code text-xs"
            style={{
              backgroundColor: "var(--sage-light)",
              color: "var(--sage)",
              border: "1px solid var(--paper-ruled)",
            }}
          >
            <span
              className="w-2 h-2 rounded-full anim-pulse-dot"
              style={{ backgroundColor: "var(--sage)" }}
            />
            <Users className="w-3.5 h-3.5" />
            <span>
              {activeScholars === 0
                ? "Start a sprint to lead the room"
                : `${activeScholars} scholar${activeScholars !== 1 ? "s" : ""} focusing now`}
            </span>
          </div>
        )}
      </div>

      {/* Preset Selector */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PRESETS) as Array<Exclude<PresetKey, "custom">>).map((k) => {
              const active = preset === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => selectPreset(k)}
                  className="px-3 py-1.5 rounded-xs text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  style={{
                    backgroundColor: active ? "var(--ink)" : "var(--paper)",
                    color: active ? "var(--paper)" : "var(--ink-soft)",
                    border: "1px solid var(--paper-ruled)",
                  }}
                >
                  <span>{PRESETS[k].label}</span>
                  <span className="font-mono-code text-[10px] opacity-75">
                    {PRESETS[k].sub}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => selectPreset("custom")}
              className="px-3 py-1.5 rounded-xs text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: preset === "custom" ? "var(--ink)" : "var(--paper)",
                color: preset === "custom" ? "var(--paper)" : "var(--ink-soft)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              Custom
            </button>
          </div>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: "var(--ink-muted)" }}>
            <input
              type="checkbox"
              checked={autoStartBreak}
              onChange={(e) => setAutoStartBreak(e.target.checked)}
            />
            Auto-start break
          </label>
        </div>

        {preset === "custom" && (
          <div className="grid grid-cols-3 gap-3 pt-2" style={{ borderTop: "1px solid var(--paper-ruled)" }}>
            <div>
              <label className="field-label">Focus (min)</label>
              <input
                type="number"
                min={1}
                max={180}
                className="field-input font-mono-code text-xs"
                value={customMins.work}
                onChange={(e) => updateCustomMin("work", Number(e.target.value))}
              />
            </div>
            <div>
              <label className="field-label">Short Break</label>
              <input
                type="number"
                min={1}
                max={60}
                className="field-input font-mono-code text-xs"
                value={customMins.shortBreak}
                onChange={(e) => updateCustomMin("shortBreak", Number(e.target.value))}
              />
            </div>
            <div>
              <label className="field-label">Long Break</label>
              <input
                type="number"
                min={1}
                max={90}
                className="field-input font-mono-code text-xs"
                value={customMins.longBreak}
                onChange={(e) => updateCustomMin("longBreak", Number(e.target.value))}
              />
            </div>
          </div>
        )}
      </div>

      {/* Mode Switch + Main Timer + Checklist Grid */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4 min-w-0">
          <div className="flex justify-center gap-2 flex-wrap">
            {(
              [
                { k: "work" as const, label: `Focus (${activeConfig.work}m)` },
                { k: "shortBreak" as const, label: `Short Break (${activeConfig.shortBreak}m)` },
                { k: "longBreak" as const, label: `Long Break (${activeConfig.longBreak}m)` },
              ]
            ).map((m) => (
              <button
                key={m.k}
                type="button"
                onClick={() => switchMode(m.k)}
                className={mode === m.k ? "btn-ink text-xs" : "btn-outline text-xs"}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="surface-card p-6 sm:p-8">{timerStage}</div>
        </div>

        {/* Right Column: Course Tag, Sprint Checklist, Stats & Log */}
        <div className="lg:col-span-5 space-y-4 min-w-0">
          {/* Course Tag + Checklist */}
          <div className="surface-card p-5 space-y-4">
            <div>
              <label className="field-label">Active Course Tag</label>
              <select
                className="field-input text-xs"
                value={courseTag}
                onChange={(e) => setCourseTag(e.target.value)}
              >
                {COURSE_TAGS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              <div className="field-label mb-0">Sprint Goals</div>
              <form onSubmit={addTask} className="flex gap-2">
                <input
                  className="field-input text-xs"
                  placeholder="e.g. Solve 15 MTH 101 questions..."
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                />
                <button type="submit" className="btn-ink text-xs px-3 shrink-0" aria-label="Add goal">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </form>

              {tasks.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--ink-muted)" }}>
                  Add 1–3 clear goals for this focus block so you stay on target.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {tasks.map((t) => (
                    <div
                      key={t.id}
                      className="surface-inset px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setTasks((prev) =>
                            prev.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x))
                          )
                        }
                        className="flex items-center gap-2 text-left text-xs min-w-0 flex-1 cursor-pointer"
                      >
                        {t.done ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: "var(--sage)" }} />
                        ) : (
                          <Circle className="w-4 h-4 shrink-0" style={{ color: "var(--ink-muted)" }} />
                        )}
                        <span className={`truncate ${t.done ? "line-through opacity-60" : ""}`}>
                          {t.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTasks((prev) => prev.filter((x) => x.id !== t.id))}
                        className="p-1 cursor-pointer shrink-0"
                        style={{ color: "var(--ink-muted)" }}
                        aria-label="Remove goal"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="surface-card p-4">
              <div className="font-mono-code text-2xl font-bold" style={{ color: "var(--sage)" }}>
                {todayMins}m
              </div>
              <div className="text-[11px] mt-1" style={{ color: "var(--ink-muted)" }}>
                Focused Today ({todayLogs.length})
              </div>
            </div>
            <div className="surface-card p-4">
              <div className="font-mono-code text-2xl font-bold">{weekMins}m</div>
              <div className="text-[11px] mt-1" style={{ color: "var(--ink-muted)" }}>
                Last 7 Days
              </div>
            </div>
          </div>

          {/* Today's Focus Log */}
          {todayLogs.length > 0 && (
            <div className="surface-card p-4 space-y-2.5">
              <div
                className="font-mono-code text-[11px] uppercase tracking-wider"
                style={{ color: "var(--ink-muted)" }}
              >
                Today&apos;s Completed Blocks
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {todayLogs.map((l) => (
                  <div
                    key={l.id}
                    className="surface-inset px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span
                        className="font-mono-code text-[10px] font-semibold mr-1.5"
                        style={{ color: "var(--sage)" }}
                      >
                        {l.course}
                      </span>
                      <span className="truncate">{l.note}</span>
                    </div>
                    <span
                      className="font-mono-code text-[10px] shrink-0"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {l.mins}m · {l.time}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
