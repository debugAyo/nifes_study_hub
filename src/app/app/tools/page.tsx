"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { TiltCard } from "@/components/motion/TiltCard";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calculator,
  CalendarClock,
  FlaskConical,
  Layers,
  PenLine,
  Search,
  Sigma,
  Timer,
} from "lucide-react";

type ToolCategory =
  | "All"
  | "Memory & Recall"
  | "Planning"
  | "STEM & Labs"
  | "Focus"
  | "Grades";

interface ToolItem {
  href: string;
  title: string;
  category: Exclude<ToolCategory, "All">;
  description: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: string;
}

const TOOLS: ToolItem[] = [
  {
    href: "/app/tools/flashcards",
    title: "Active Recall Flashcards",
    category: "Memory & Recall",
    description:
      "Turn approved course CBT banks into spaced-repetition decks or build custom cards with Again, Hard, Good, and Easy scheduling.",
    badge: "New",
    icon: Layers,
    highlight: "Auto-syncs with CBT bank",
  },
  {
    href: "/app/tools/planner",
    title: "Exam Countdown & Revision Planner",
    category: "Planning",
    description:
      "Add upcoming exam dates and get backward-mapped review checkpoints (Day 1, 3, 7, 14, and Final Mock) linked to course folders.",
    badge: "New",
    icon: CalendarClock,
    highlight: "Spaced intervals",
  },
  {
    href: "/app/tools/cgpa",
    title: "CGPA Calculator",
    category: "Grades",
    description:
      "Save courses semester-by-semester across 100L to 500L and calculate the exact GPA needed next semester for your target standing.",
    badge: "Upgraded",
    icon: BarChart3,
    highlight: "Saved transcript",
  },
  {
    href: "/app/tools/formulas",
    title: "Formula Quick-Sheet & Unit Converter",
    category: "STEM & Labs",
    description:
      "Search core equations and physical constants for MTH, PHY, CHM, MCE, EET, and GET alongside instant SI unit conversions.",
    badge: "New",
    icon: Sigma,
    highlight: "8 unit categories",
  },
  {
    href: "/app/tools/recall",
    title: "Feynman & Blurting Scratchpad",
    category: "Memory & Recall",
    description:
      "Run a timed blank-page recall sprint without notes, list what you missed after reviewing, and save your revision log privately.",
    badge: "New",
    icon: PenLine,
    highlight: "Timed recall",
  },
  {
    href: "/app/tools/lab-helper",
    title: "Lab Report & Citation Helper",
    category: "STEM & Labs",
    description:
      "Compute mean, standard deviation, and percentage error from repeated lab readings, and format clean IEEE or APA 7th references.",
    badge: "New",
    icon: FlaskConical,
    highlight: "IEEE & APA 7th",
  },
  {
    href: "/app/tools/pomodoro",
    title: "Pomodoro Focus",
    category: "Focus",
    description:
      "Structured focus sprints with synthesized ambient soundscapes (soft rain, brown noise), session intention, and streak tracking.",
    badge: "Upgraded",
    icon: Timer,
    highlight: "Ambient audio",
  },
  {
    href: "/app/tools/calculator",
    title: "Scientific Calculator",
    category: "STEM & Labs",
    description:
      "Clean keyboard-ready scientific calculator for quick trigonometry, logarithms, powers, and exam practice calculations.",
    badge: "Core",
    icon: Calculator,
  },
];

const CATEGORIES: ToolCategory[] = [
  "All",
  "Memory & Recall",
  "Planning",
  "STEM & Labs",
  "Focus",
  "Grades",
];

export default function AcademicToolsHubPage() {
  const [category, setCategory] = useState<ToolCategory>("All");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (category !== "All" && tool.category !== category) return false;
      if (!q) return true;
      return (
        tool.title.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        (tool.highlight || "").toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div
            className="font-mono-code text-[11px] uppercase tracking-wider mb-1"
            style={{ color: "var(--sage)" }}
          >
            Academic Workbench
          </div>
          <h1 className="font-serif-editorial text-3xl font-semibold">
            Academic Tools
          </h1>
          <p className="text-sm mt-1 max-w-2xl" style={{ color: "var(--ink-muted)" }}>
            Evidence-based study utilities built around retrieval practice, spaced
            revision, STEM calculations, and semester grade tracking.
          </p>
        </div>
        <Link href="/app/cbt" className="btn-outline text-xs">
          <BookOpen className="w-3.5 h-3.5" /> Open CBT Practice
        </Link>
      </div>

      {/* Search + Category Filters */}
      <div className="surface-card p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
            style={{ color: "var(--ink-muted)" }}
          />
          <input
            className="field-input pl-9"
            placeholder="Search tools (e.g. flashcards, exam, unit, citation, GPA)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className="px-2.5 py-1.5 rounded-xs font-mono-code text-[11px] font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--ink)" : "var(--paper)",
                  color: active ? "var(--paper)" : "var(--ink-soft)",
                  border: "1px solid var(--paper-ruled)",
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tool Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-2">
          <div className="font-semibold text-sm">No tools matched your search.</div>
          <button
            type="button"
            onClick={() => {
              setCategory("All");
              setQuery("");
            }}
            className="btn-outline text-xs"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" key={`${category}-${query}`}>
          {filtered.map((tool, idx) => {
            const Icon = tool.icon;
            const isNew = tool.badge === "New";
            const isUpgraded = tool.badge === "Upgraded";
            return (
              <div
                key={tool.href}
                className="anim-fade-up"
                style={{ animationDelay: `${Math.min(idx, 8) * 55}ms` }}
              >
              <TiltCard className="surface-card h-full">
              <Link
                href={tool.href}
                className="p-5 h-full flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className="w-10 h-10 rounded-xs inline-flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: "var(--sage-light)",
                        color: "var(--sage)",
                        border: "1px solid var(--paper-ruled)",
                      }}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <span
                        className="font-mono-code text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-xs"
                        style={{
                          backgroundColor: "var(--paper)",
                          color: "var(--ink-muted)",
                          border: "1px solid var(--paper-ruled)",
                        }}
                      >
                        {tool.category}
                      </span>
                      <span
                        className="font-mono-code text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-xs font-semibold"
                        style={{
                          backgroundColor: isNew
                            ? "var(--sage-light)"
                            : isUpgraded
                            ? "var(--amber-light)"
                            : "var(--paper-darker)",
                          color: isNew
                            ? "var(--sage)"
                            : isUpgraded
                            ? "var(--amber)"
                            : "var(--ink-soft)",
                        }}
                      >
                        {tool.badge}
                      </span>
                    </div>
                  </div>
                  <div>
                    <h2 className="font-serif-editorial text-xl font-semibold">
                      {tool.title}
                    </h2>
                    <p
                      className="text-sm mt-1 leading-relaxed"
                      style={{ color: "var(--ink-muted)" }}
                    >
                      {tool.description}
                    </p>
                  </div>
                </div>

                <div
                  className="pt-3 flex items-center justify-between text-xs font-semibold"
                  style={{ borderTop: "1px solid var(--paper-ruled)" }}
                >
                  <span
                    className="font-mono-code text-[11px]"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {tool.highlight || "Ready offline"}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 transition-transform group-hover:translate-x-0.5"
                    style={{ color: "var(--sage)" }}
                  >
                    Open Tool <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
              </TiltCard>
              </div>
            );
          })}
        </div>
      )}

      {/* Privacy & Storage Note */}
      <div
        className="surface-inset p-4 text-xs flex flex-wrap items-center justify-between gap-2"
        style={{ color: "var(--ink-muted)" }}
      >
        <span>
          Your saved semesters, custom flashcard decks, exam dates, and recall
          notes are stored privately on this device for instant access even on
          slow connections.
        </span>
        <span className="font-mono-code text-[11px]" style={{ color: "var(--sage)" }}>
          {TOOLS.length} tools ready
        </span>
      </div>
    </div>
  );
}
