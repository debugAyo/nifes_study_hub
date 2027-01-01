"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  DownloadCloud,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";

interface Flashcard {
  id: string;
  deck: string;
  front: string;
  back: string;
  hint?: string;
  intervalDays: number;
  reps: number;
  dueAt: string; // YYYY-MM-DD
}

interface ApiQuestion {
  id: number;
  level: string;
  course: string;
  code?: string;
  topic?: string;
  type: string;
  question: string;
  answer: string;
  status?: string;
}

const STORAGE_KEY = "nifes_flashcards_v1";

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function uid() {
  return `fc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function FlashcardsPage() {
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [selectedDeck, setSelectedDeck] = useState<string>("All");
  const [flipped, setFlipped] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const [newDeck, setNewDeck] = useState("CHM 101");
  const [newFront, setNewFront] = useState("");
  const [newBack, setNewBack] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Flashcard[];
        if (Array.isArray(parsed)) setCards(parsed);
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
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
    } catch {
      // ignore
    }
  }, [cards, hydrated]);

  const decks = useMemo(() => {
    const map = new Map<string, { total: number; due: number }>();
    const today = todayKey();
    for (const c of cards) {
      const entry = map.get(c.deck) || { total: 0, due: 0 };
      entry.total += 1;
      if (c.dueAt <= today) entry.due += 1;
      map.set(c.deck, entry);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [cards]);

  const dueQueue = useMemo(() => {
    const today = todayKey();
    return cards.filter(
      (c) => (selectedDeck === "All" || c.deck === selectedDeck) && c.dueAt <= today
    );
  }, [cards, selectedDeck]);

  const activeCard = dueQueue[0] || null;

  const rateCard = useCallback(
    (quality: "again" | "hard" | "good" | "easy") => {
      if (!activeCard) return;
      const intervalDays =
        quality === "again"
          ? 0
          : quality === "hard"
          ? Math.max(1, Math.round((activeCard.intervalDays || 1) * 1.2))
          : quality === "good"
          ? Math.max(3, Math.round((activeCard.intervalDays || 1) * 2.2))
          : Math.max(7, Math.round((activeCard.intervalDays || 2) * 3.0));

      const nextDue = todayKey(intervalDays);
      setCards((prev) => {
        const updated = prev.map((c) =>
          c.id === activeCard.id
            ? {
                ...c,
                intervalDays,
                reps: quality === "again" ? 0 : c.reps + 1,
                dueAt: nextDue,
              }
            : c
        );
        // Move "again" cards to the back so the student reviews another card first
        if (quality === "again") {
          const item = updated.find((c) => c.id === activeCard.id);
          return item
            ? [...updated.filter((c) => c.id !== activeCard.id), item]
            : updated;
        }
        return updated;
      });
      setFlipped(false);
    },
    [activeCard]
  );

  // Keyboard shortcuts: Space to flip, 1-4 to rate
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!activeCard) return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped) {
        if (e.key === "1") rateCard("again");
        else if (e.key === "2") rateCard("hard");
        else if (e.key === "3") rateCard("good");
        else if (e.key === "4") rateCard("easy");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeCard, flipped, rateCard]);

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    const front = newFront.trim();
    const back = newBack.trim();
    const deck = newDeck.trim() || "General";
    if (!front || !back) return;
    setCards((prev) => [
      {
        id: uid(),
        deck,
        front,
        back,
        intervalDays: 0,
        reps: 0,
        dueAt: todayKey(),
      },
      ...prev,
    ]);
    setNewFront("");
    setNewBack("");
    setShowNewForm(false);
    setSelectedDeck(deck);
  };

  const handleImportFromCbt = async () => {
    setImporting(true);
    setImportMsg(null);
    try {
      const res = await fetch("/api/questions");
      if (!res.ok) {
        setImportMsg("Could not load course question bank right now.");
        return;
      }
      const json = (await res.json()) as { data?: ApiQuestion[] };
      const rows = (json.data || []).filter((q) => q.question && q.answer);
      const existingFronts = new Set(cards.map((c) => c.front.trim().toLowerCase()));
      const additions: Flashcard[] = [];
      for (const q of rows) {
        const cleanFront = q.question.trim();
        if (existingFronts.has(cleanFront.toLowerCase())) continue;
        existingFronts.add(cleanFront.toLowerCase());
        const deckName = (q.code || q.course || "100L Bank").trim();
        additions.push({
          id: uid(),
          deck: deckName,
          front: cleanFront,
          back: q.answer.trim(),
          hint: q.topic || `${q.level}L`,
          intervalDays: 0,
          reps: 0,
          dueAt: todayKey(),
        });
      }
      if (additions.length === 0) {
        setImportMsg("All available questions from your accessible bank are already in your decks.");
      } else {
        setCards((prev) => [...prev, ...additions]);
        setImportMsg(`Imported ${additions.length} flashcards from your course bank.`);
      }
    } catch {
      setImportMsg("Network error while importing questions.");
    } finally {
      setImporting(false);
    }
  };

  const deleteActiveCard = () => {
    if (!activeCard) return;
    setCards((prev) => prev.filter((c) => c.id !== activeCard.id));
    setFlipped(false);
  };

  const resetDeckProgress = (deck: string) => {
    const today = todayKey();
    setCards((prev) =>
      prev.map((c) =>
        deck === "All" || c.deck === deck
          ? { ...c, dueAt: today, intervalDays: 0, reps: 0 }
          : c
      )
    );
    setFlipped(false);
  };

  const totalDue = cards.filter((c) => c.dueAt <= todayKey()).length;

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
          <h1 className="font-serif-editorial text-3xl font-semibold">
            Active Recall Flashcards
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Practice spaced repetition using your approved CBT course banks or your own
            custom decks. Press Space to flip and 1–4 to rate recall.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleImportFromCbt}
            disabled={importing}
            className="btn-outline text-xs"
          >
            <DownloadCloud className="w-3.5 h-3.5" />
            {importing ? "Importing..." : "Import from CBT Bank"}
          </button>
          <button
            type="button"
            onClick={() => setShowNewForm((s) => !s)}
            className="btn-ink text-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New Card
          </button>
        </div>
      </div>

      {importMsg && (
        <div
          className="surface-inset px-4 py-2.5 text-xs font-medium"
          style={{ color: "var(--sage)" }}
        >
          {importMsg}
        </div>
      )}

      {/* Create Card Drawer */}
      {showNewForm && (
        <form onSubmit={handleCreateCard} className="surface-card p-5 space-y-3">
          <div className="font-semibold text-sm">Add Custom Flashcard</div>
          <div>
            <label className="field-label">Deck / Course Code</label>
            <input
              className="field-input max-w-xs"
              value={newDeck}
              onChange={(e) => setNewDeck(e.target.value)}
              placeholder="e.g. PHY 101"
              required
            />
          </div>
          <div>
            <label className="field-label">Front (Question / Prompt)</label>
            <textarea
              className="field-input min-h-[70px]"
              value={newFront}
              onChange={(e) => setNewFront(e.target.value)}
              placeholder="State Newton's Second Law of Motion in momentum form."
              required
            />
          </div>
          <div>
            <label className="field-label">Back (Answer / Explanation)</label>
            <textarea
              className="field-input min-h-[80px]"
              value={newBack}
              onChange={(e) => setNewBack(e.target.value)}
              placeholder="The net force acting on a body equals the rate of change of its linear momentum: F = dp/dt."
              required
            />
          </div>
          <div className="flex items-center gap-2">
            <button type="submit" className="btn-sage text-xs">
              Save Card
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="btn-outline text-xs"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Deck Filter Strip */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedDeck("All");
            setFlipped(false);
          }}
          className="px-3 py-1.5 rounded-xs font-mono-code text-[11px] font-semibold cursor-pointer"
          style={{
            backgroundColor: selectedDeck === "All" ? "var(--ink)" : "var(--paper-bright)",
            color: selectedDeck === "All" ? "var(--paper)" : "var(--ink-soft)",
            border: "1px solid var(--paper-ruled)",
          }}
        >
          All Decks ({totalDue} due)
        </button>
        {decks.map(([name, info]) => {
          const active = selectedDeck === name;
          return (
            <button
              key={name}
              type="button"
              onClick={() => {
                setSelectedDeck(name);
                setFlipped(false);
              }}
              className="px-3 py-1.5 rounded-xs font-mono-code text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: active ? "var(--ink)" : "var(--paper-bright)",
                color: active ? "var(--paper)" : "var(--ink-soft)",
                border: "1px solid var(--paper-ruled)",
              }}
            >
              {name} ({info.due}/{info.total})
            </button>
          );
        })}
      </div>

      {/* Review Stage */}
      {cards.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-4">
          <Layers className="w-8 h-8 mx-auto" style={{ color: "var(--sage)" }} />
          <div className="space-y-1">
            <h2 className="font-serif-editorial text-xl font-semibold">
              Your flashcard desk is empty
            </h2>
            <p className="text-sm max-w-md mx-auto" style={{ color: "var(--ink-muted)" }}>
              Click &quot;Import from CBT Bank&quot; to auto-build spaced-repetition
              decks from approved course questions, or create your own card.
            </p>
          </div>
          <div className="flex justify-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleImportFromCbt}
              disabled={importing}
              className="btn-sage text-xs"
            >
              <DownloadCloud className="w-3.5 h-3.5" /> Import from CBT Bank
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(true)}
              className="btn-outline text-xs"
            >
              <Plus className="w-3.5 h-3.5" /> Create First Card
            </button>
          </div>
        </div>
      ) : !activeCard ? (
        <div className="surface-card p-10 text-center space-y-4">
          <div
            className="font-mono-code text-xs uppercase tracking-wider"
            style={{ color: "var(--sage)" }}
          >
            Session Complete
          </div>
          <h2 className="font-serif-editorial text-2xl font-semibold">
            You are all caught up for today
          </h2>
          <p className="text-sm max-w-md mx-auto" style={{ color: "var(--ink-muted)" }}>
            Every due card in {selectedDeck === "All" ? "your decks" : selectedDeck} has
            been reviewed and scheduled for its next optimal recall interval.
          </p>
          <button
            type="button"
            onClick={() => resetDeckProgress(selectedDeck)}
            className="btn-outline text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Practice Again Now
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="surface-card p-6 md:p-8 min-h-[260px] flex flex-col justify-between gap-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs"
                  style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                >
                  {activeCard.deck}
                </span>
                {activeCard.hint && (
                  <span
                    className="font-mono-code text-[11px]"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {activeCard.hint}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span
                  className="font-mono-code text-xs"
                  style={{ color: "var(--ink-muted)" }}
                >
                  {dueQueue.length} due
                </span>
                <button
                  type="button"
                  onClick={deleteActiveCard}
                  className="p-1 cursor-pointer"
                  style={{ color: "var(--ink-muted)" }}
                  title="Delete card"
                  aria-label="Delete card"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              onClick={() => setFlipped((f) => !f)}
              className="flip-scene cursor-pointer select-none"
            >
              <div className={`flip-card min-h-[200px] ${flipped ? "is-flipped" : ""}`}>
                <div className="flip-face surface-inset p-5 min-h-[200px] flex flex-col justify-center">
                  <div
                    className="font-mono-code text-[10px] uppercase tracking-wider mb-1.5"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Prompt
                  </div>
                  <div className="text-base md:text-lg font-medium leading-relaxed whitespace-pre-wrap">
                    {activeCard.front}
                  </div>
                  <div
                    className="font-mono-code text-[10px] mt-4"
                    style={{ color: "var(--ink-faint)" }}
                  >
                    Tap card or press Space to flip
                  </div>
                </div>
                <div
                  className="flip-face flip-back surface-inset p-5 flex flex-col"
                  style={{ borderColor: "var(--sage)" }}
                >
                  <div
                    className="font-mono-code text-[10px] uppercase tracking-wider mb-1.5"
                    style={{ color: "var(--sage)" }}
                  >
                    Answer & Explanation
                  </div>
                  <div
                    className="text-sm md:text-base leading-relaxed whitespace-pre-wrap"
                    style={{ color: "var(--ink-soft)" }}
                  >
                    {activeCard.back}
                  </div>
                </div>
              </div>
            </div>

            {!flipped ? (
              <button
                type="button"
                onClick={() => setFlipped(true)}
                className="btn-ink w-full py-3"
              >
                Show Answer (Space)
              </button>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => rateCard("again")}
                  className="btn-outline flex-col py-2.5 gap-0.5"
                  style={{ color: "var(--red)" }}
                >
                  <span className="text-xs font-bold">1 · Again</span>
                  <span className="font-mono-code text-[10px]">Re-queue</span>
                </button>
                <button
                  type="button"
                  onClick={() => rateCard("hard")}
                  className="btn-outline flex-col py-2.5 gap-0.5"
                  style={{ color: "var(--amber)" }}
                >
                  <span className="text-xs font-bold">2 · Hard</span>
                  <span className="font-mono-code text-[10px]">1+ day</span>
                </button>
                <button
                  type="button"
                  onClick={() => rateCard("good")}
                  className="btn-outline flex-col py-2.5 gap-0.5"
                  style={{ color: "var(--sage)" }}
                >
                  <span className="text-xs font-bold">3 · Good</span>
                  <span className="font-mono-code text-[10px]">3+ days</span>
                </button>
                <button
                  type="button"
                  onClick={() => rateCard("easy")}
                  className="btn-sage flex-col py-2.5 gap-0.5"
                >
                  <span className="text-xs font-bold">4 · Easy</span>
                  <span className="font-mono-code text-[10px] opacity-90">7+ days</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
