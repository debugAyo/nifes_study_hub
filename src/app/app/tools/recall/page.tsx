"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Pause, Play, RotateCcw, Save, Trash2 } from "lucide-react";

interface RecallEntry {
  id: string;
  course: string;
  topic: string;
  recalled: string;
  missed: string;
  savedAt: string;
}

const STORAGE_KEY = "nifes_recall_scratchpad_v1";

export default function RecallScratchpadPage() {
  const [course, setCourse] = useState("PHY 101");
  const [topic, setTopic] = useState("");
  const [recalled, setRecalled] = useState("");
  const [missed, setMissed] = useState("");

  const [durationMins, setDurationMins] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(5 * 60);
  const [running, setRunning] = useState(false);

  const [history, setHistory] = useState<RecallEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RecallEntry[];
        if (Array.isArray(parsed)) setHistory(parsed);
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
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history, hydrated]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const setTimer = (mins: number) => {
    setRunning(false);
    setDurationMins(mins);
    setSecondsLeft(mins * 60);
  };

  const handleSave = () => {
    if (!recalled.trim() && !missed.trim()) return;
    const entry: RecallEntry = {
      id: `rc-${Date.now().toString(36)}`,
      course: course.trim().toUpperCase() || "GENERAL",
      topic: topic.trim() || "Untitled Topic",
      recalled: recalled.trim(),
      missed: missed.trim(),
      savedAt: new Date().toISOString().slice(0, 10),
    };
    setHistory((prev) => [entry, ...prev]);
    setTopic("");
    setRecalled("");
    setMissed("");
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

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
          Feynman & Blurting Scratchpad
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
          Close your notes, set the timer, and explain everything you remember in plain
          words. Then open your course PDF to log the exact gaps you missed.
        </p>
      </div>

      {/* Timer Bar */}
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          {[3, 5, 10].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setTimer(m)}
              className="px-2.5 py-1 rounded-xs font-mono-code text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: durationMins === m ? "var(--ink)" : "var(--paper)",
                color: durationMins === m ? "var(--paper)" : "var(--ink-soft)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {m}m
            </button>
          ))}
        </div>

        <div className="font-mono-code text-2xl font-bold">
          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="btn-ink text-xs"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {running ? "Pause" : "Start Sprint"}
          </button>
          <button
            type="button"
            onClick={() => setTimer(durationMins)}
            className="btn-outline text-xs"
            aria-label="Reset timer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active Scratchpad */}
      <div className="surface-card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="field-label">Course Code</label>
            <input
              className="field-input"
              placeholder="e.g. CHM 101"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="field-label">Topic</label>
            <input
              className="field-input"
              placeholder="e.g. Thermodynamics - First Law & Enthalpy"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="field-label">
              Step 1 · Write Everything You Remember (No Notes)
            </label>
            <textarea
              className="field-input min-h-[200px] leading-relaxed"
              placeholder="Explain the concept as if teaching a coursemate..."
              value={recalled}
              onChange={(e) => setRecalled(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label" style={{ color: "var(--amber)" }}>
              Step 2 · Gaps & Corrections After Checking Notes
            </label>
            <textarea
              className="field-input min-h-[200px] leading-relaxed"
              placeholder="List formulas, definitions, or exceptions you forgot or got wrong..."
              value={missed}
              onChange={(e) => setMissed(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleSave} className="btn-sage text-xs">
              <Save className="w-3.5 h-3.5" /> Save Revision Log
            </button>
            <Link href="/app/materials" className="btn-outline text-xs">
              Open Course Notes
            </Link>
          </div>
          {savedToast && (
            <span className="font-mono-code text-xs" style={{ color: "var(--sage)" }}>
              Saved to your revision log.
            </span>
          )}
        </div>
      </div>

      {/* Saved History */}
      {history.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-serif-editorial text-xl font-semibold">
            Saved Recall Logs ({history.length})
          </h2>
          {history.map((item) => (
            <div key={item.id} className="surface-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className="font-mono-code text-[10px] font-semibold px-2 py-0.5 rounded-xs mr-2"
                    style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                  >
                    {item.course}
                  </span>
                  <span className="font-semibold text-sm">{item.topic}</span>
                  <span
                    className="font-mono-code text-[11px] ml-2"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {item.savedAt}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHistory((prev) => prev.filter((x) => x.id !== item.id))}
                  className="p-1 cursor-pointer"
                  style={{ color: "var(--red)" }}
                  aria-label="Delete log"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="surface-inset p-3 whitespace-pre-wrap">
                  <div
                    className="font-mono-code text-[10px] uppercase tracking-wider mb-1"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Recalled
                  </div>
                  {item.recalled || "--"}
                </div>
                <div className="surface-inset p-3 whitespace-pre-wrap">
                  <div
                    className="font-mono-code text-[10px] uppercase tracking-wider mb-1"
                    style={{ color: "var(--amber)" }}
                  >
                    Missed / Gaps
                  </div>
                  {item.missed || "--"}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
