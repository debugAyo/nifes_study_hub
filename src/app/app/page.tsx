"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Clock, FileText, ArrowRight, PlusCircle } from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";

interface QuestionRow {
  id: number;
  level: string;
  course: string;
  code: string;
  year: string;
  type: string;
}

interface MaterialRow {
  id: number;
  level: string;
  course: string;
  title: string;
  type: string;
  fileUrl: string;
}

interface QuizSessionRow {
  id: number;
  level: string;
  course: string;
  score: number;
  total: number;
  createdAt: string;
}

export default function DashboardPage() {
  const { profile, isAdmin } = useScholarProfile();
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [materials, setMaterials] = useState<MaterialRow[]>([]);
  const [sessions, setSessions] = useState<QuizSessionRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/questions").then((r) => (r.ok ? r.json() : { data: [] })),
      fetch("/api/materials").then((r) => (r.ok ? r.json() : { data: [] })),
      fetch("/api/quiz-sessions").then((r) => (r.ok ? r.json() : { data: [] })),
    ])
      .then(([qRes, mRes, sRes]) => {
        if (!active) return;
        setQuestions(qRes.data || []);
        setMaterials(mRes.data || []);
        setSessions(sRes.data || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.level]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const courseMap = new Map<string, { course: string; code: string; level: string; count: number }>();
  questions.forEach((q) => {
    const key = `${q.level}|${q.course}`;
    const curr = courseMap.get(key) || { course: q.course, code: q.code || "", level: q.level, count: 0 };
    curr.count += 1;
    courseMap.set(key, curr);
  });
  const courses = Array.from(courseMap.values());

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-code text-xs uppercase tracking-wider mb-1" style={{ color: "var(--sage)" }}>
            {greeting} · {isAdmin ? "All Levels (Admin)" : `${profile?.level || "100"} Level Workspace`}
          </p>
          <h1 className="font-serif-editorial text-3xl md:text-4xl font-semibold">
            Your Study Hub
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Past questions, course materials, and timed CBT practice tailored to your academic level.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/app/cbt" className="btn-sage">
            <Clock className="w-4 h-4" /> Launch CBT Exam
          </Link>
          <Link href="/app/contribute" className="btn-outline">
            <PlusCircle className="w-4 h-4" /> Contribute
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="surface-card p-5">
          <div className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
            Accessible Questions
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : questions.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {isAdmin ? "Across 100L–500L" : `In ${profile?.level || "100"} Level`}
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
            Courses Indexed
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : courses.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Active subjects
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
            Study Materials
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : materials.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            PDFs &amp; lecture notes
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="font-mono-code text-[11px] uppercase tracking-wider" style={{ color: "var(--ink-muted)" }}>
            CBT Attempts
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? "—" : sessions.length}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Recorded sessions
          </div>
        </div>
      </div>

      {/* Browse by Course */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold">Browse by Course</h2>
            <p className="text-sm" style={{ color: "var(--ink-muted)" }}>
              Select a course to study past questions and worked solutions.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="surface-card p-5 h-32 animate-pulse" />
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="surface-card p-8 text-center">
            <BookOpen className="w-8 h-8 mx-auto mb-3" style={{ color: "var(--ink-faint)" }} />
            <h3 className="font-serif-editorial text-lg font-semibold mb-1">
              No {profile?.level || "100"} Level questions yet
            </h3>
            <p className="text-sm mb-4" style={{ color: "var(--ink-muted)" }}>
              Contribute past questions to help build your level&apos;s archive.
            </p>
            <Link href="/app/contribute" className="btn-ink">
              Add First Question
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((c) => (
              <Link
                key={`${c.level}-${c.course}`}
                href={`/app/questions/${c.level}?course=${encodeURIComponent(c.course)}`}
                className="surface-card p-5 hover:border-current transition-colors flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="font-mono-code text-xs px-2 py-0.5 rounded-xs font-semibold"
                    style={{ backgroundColor: "var(--sage-light)", color: "var(--sage)" }}
                  >
                    {c.level}L
                  </span>
                  <span className="font-mono-code text-xs" style={{ color: "var(--ink-muted)" }}>
                    {c.count} PQ{c.count !== 1 ? "s" : ""}
                  </span>
                </div>
                <div>
                  <div className="font-semibold text-base">{c.course}</div>
                  {c.code && (
                    <div className="font-mono-code text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                      {c.code}
                    </div>
                  )}
                </div>
                <div className="text-xs font-medium inline-flex items-center gap-1" style={{ color: "var(--sage)" }}>
                  Study Questions <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Recent Materials */}
      {materials.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-serif-editorial text-2xl font-semibold">Recent Course Materials</h2>
            <Link href="/app/materials" className="text-xs font-mono-code" style={{ color: "var(--sage)" }}>
              View all →
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {materials.slice(0, 3).map((m) => (
              <div key={m.id} className="surface-card p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <FileText className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "var(--sage)" }} />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm truncate">{m.title}</div>
                    <div className="font-mono-code text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                      {m.level}L · {m.course}
                    </div>
                  </div>
                </div>
                <a
                  href={m.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-outline text-xs py-1.5"
                >
                  Open File
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Quiz History */}
      {sessions.length > 0 && (
        <section className="surface-card p-6">
          <h2 className="font-serif-editorial text-xl font-semibold mb-4">Recent CBT Attempts</h2>
          <div className="space-y-2.5">
            {sessions.slice(0, 5).map((s) => {
              const pct = Math.round((s.score / Math.max(1, s.total)) * 100);
              return (
                <div key={s.id} className="surface-inset p-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm">
                      {s.course} ({s.level}L)
                    </div>
                    <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                      {new Date(s.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right font-mono-code">
                    <div
                      className="text-sm font-bold"
                      style={{ color: pct >= 70 ? "var(--sage)" : pct >= 50 ? "var(--amber)" : "var(--red)" }}
                    >
                      {pct}%
                    </div>
                    <div className="text-xs" style={{ color: "var(--ink-muted)" }}>
                      {s.score}/{s.total}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
