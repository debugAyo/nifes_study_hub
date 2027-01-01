"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Eye,
  FileText,
  Flame,
  FolderOpen,
  History,
  PlusCircle,
  Send,
  Trophy,
} from "lucide-react";
import { useScholarProfile } from "@/components/AppShell";
import {
  computeStreakStats,
  formatRelativeTime,
  getCourseSubtitle,
  readLocalStudyActivity,
  recordStudyActivity,
  writeLocalStudyActivity,
  type RecentStudyItem,
  type StudyActivityData,
} from "@/lib/study-activity";
import {
  MaterialPreviewModal,
  type PreviewableMaterial,
} from "@/components/MaterialPreviewModal";
import { TiltCard } from "@/components/motion/TiltCard";
import { CountUp } from "@/components/motion/CountUp";
import { ProgressRing } from "@/components/motion/ProgressRing";
import { StudyCube } from "@/components/motion/StudyCube";
import { Magnetic } from "@/components/motion/Magnetic";

interface QuestionRow {
  id: number;
  level: string;
  course: string;
  code: string;
  type: string;
  status?: string;
  userId?: string | null;
}

interface MaterialRow extends PreviewableMaterial {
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
  const [activity, setActivity] = useState<StudyActivityData>({
    activeDates: [],
    recentItems: [],
  });
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<MaterialRow | null>(null);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.clerkId) {
      setActivity(readLocalStudyActivity(profile.clerkId));
    }
  }, [profile?.clerkId]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/questions")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/materials")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/quiz-sessions")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .catch(() => ({ data: [] })),
      fetch("/api/activity")
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([qRes, mRes, sRes, aRes]) => {
        if (!active) return;
        setQuestions(qRes.data || []);
        setMaterials(mRes.data || []);
        setSessions(sRes.data || []);
        if (aRes?.data) {
          const remote = aRes.data as StudyActivityData;
          setActivity(remote);
          if (profile?.clerkId) {
            writeLocalStudyActivity(profile.clerkId, remote);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [profile?.clerkId, profile?.level]);

  const activeLevel = profile?.level || "100";
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  // Count distinct course folders across both materials & questions
  const courseMap = new Map<
    string,
    { course: string; level: string; files: number; questions: number }
  >();
  materials.forEach((m) => {
    const clean = m.course.trim();
    const key = `${m.level}|${clean.toLowerCase()}`;
    const curr = courseMap.get(key) || {
      course: clean,
      level: m.level,
      files: 0,
      questions: 0,
    };
    curr.files += 1;
    courseMap.set(key, curr);
  });
  questions.forEach((q) => {
    const clean = q.course.trim();
    const key = `${q.level}|${clean.toLowerCase()}`;
    const curr = courseMap.get(key) || {
      course: clean,
      level: q.level,
      files: 0,
      questions: 0,
    };
    curr.questions += 1;
    courseMap.set(key, curr);
  });
  const topCourses = Array.from(courseMap.values())
    .sort((a, b) => b.files + b.questions - (a.files + a.questions))
    .slice(0, 4);

  const mySentQuestions = profile?.clerkId
    ? questions.filter((q) => q.userId === profile.clerkId)
    : [];
  const mySentMaterials = profile?.clerkId
    ? materials.filter((m) => m.userId === profile.clerkId)
    : [];
  const myTotalSent = mySentQuestions.length + mySentMaterials.length;

  const avgScore =
    sessions.length > 0
      ? Math.round(
          sessions.reduce(
            (sum, s) => sum + (s.score / Math.max(1, s.total)) * 100,
            0
          ) / sessions.length
        )
      : null;

  const streak = computeStreakStats(activity.activeDates, activity.dailyCounts);
  const maxDailyCount = Math.max(3, ...streak.last7Days.map((d) => d.count));
  const selectedDay =
    streak.last7Days.find((d) => d.dateKey === selectedDayKey) ||
    streak.last7Days[streak.last7Days.length - 1] ||
    null;
  const recentItems = activity.recentItems.slice(0, 4);

  const openRecentItem = (item: RecentStudyItem) => {
    if (item.kind === "file" && item.id) {
      const match = materials.find((m) => m.id === item.id);
      if (match) {
        setPreviewItem(match);
        void recordStudyActivity(profile?.clerkId, {
          kind: "file",
          id: match.id,
          title: match.title,
          course: match.course,
          level: match.level,
          badge: item.badge || "PDF",
        });
        return;
      }
      window.open(`/api/materials/${item.id}/file`, "_blank", "noopener,noreferrer");
      return;
    }
    if (item.kind === "cbt") {
      window.location.assign(
        `/app/cbt?course=${encodeURIComponent(item.course)}`
      );
      return;
    }
    window.location.assign(
      `/app/materials?course=${encodeURIComponent(item.course)}`
    );
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 anim-fade-up">
        <div>
          <p
            className="font-mono-code text-xs uppercase tracking-wider mb-1 flex items-center gap-2"
            style={{ color: "var(--sage)" }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full anim-pulse-dot"
              style={{ backgroundColor: "var(--sage)" }}
            />
            {greeting} ·{" "}
            {isAdmin ? "All Levels Workspace" : `${activeLevel} Level Workspace`}
          </p>
          <h1 className="font-serif-editorial text-3xl md:text-4xl font-semibold">
            Welcome back, {(profile?.fullName || "Scholar").split(/\s+/)[0]}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--ink-muted)" }}>
            Your study streak, recently opened materials, and exam history at a glance.
          </p>
        </div>

        <div className="hidden lg:flex items-center justify-center px-6 pt-1 pb-5">
          <StudyCube size={104} />
        </div>

        <div className="flex flex-wrap gap-2">
          <Magnetic>
            <Link href="/app/materials" className="btn-outline">
              <FolderOpen className="w-4 h-4" /> Course Libraries
            </Link>
          </Magnetic>
          <Magnetic>
            <Link href="/app/cbt" className="btn-sage">
              <Clock className="w-4 h-4" /> Launch CBT Exam
            </Link>
          </Magnetic>
          <Magnetic>
            <Link href="/app/contribute" className="btn-ink">
              <PlusCircle className="w-4 h-4" /> Contribute
            </Link>
          </Magnetic>
        </div>
      </div>

      {/* 5 Clean Clickable KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="anim-fade-up anim-delay-1">
        <TiltCard className="surface-card h-full">
        <a
          href="#study-streak"
          className="p-5 flex flex-col justify-between h-full"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Study Streak
            </span>
            <Flame
              className="w-4 h-4 shrink-0"
              style={{
                color: streak.currentStreak > 0 ? "var(--amber)" : "var(--ink-faint)",
              }}
            />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            <CountUp value={streak.currentStreak} />
            <span className="text-sm font-normal ml-1" style={{ color: "var(--ink-muted)" }}>
              day{streak.currentStreak !== 1 ? "s" : ""}
            </span>
          </div>
          <div
            className="text-xs mt-1"
            style={{
              color: streak.activeToday ? "var(--sage)" : "var(--ink-muted)",
            }}
          >
            {streak.activeToday ? "Studied today" : "Open a file to log today"}
          </div>
        </a>
        </TiltCard>
        </div>

        <div className="anim-fade-up anim-delay-2">
        <TiltCard className="surface-card h-full">
        <Link
          href="/app/materials"
          className="p-5 flex flex-col justify-between h-full group"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              Course Libraries
            </span>
            <FolderOpen className="w-4 h-4 shrink-0" style={{ color: "var(--sage)" }} />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? <span className="skeleton-shimmer w-12 h-8 align-middle" /> : <CountUp value={courseMap.size} />}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--sage)" }}>
            Open folders →
          </div>
        </Link>
        </TiltCard>
        </div>

        <div className="anim-fade-up anim-delay-3">
        <TiltCard className="surface-card h-full">
        <Link
          href="/app/cbt"
          className="p-5 flex flex-col justify-between h-full"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              CBT Question Bank
            </span>
            <Clock className="w-4 h-4 shrink-0" style={{ color: "var(--sage)" }} />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? <span className="skeleton-shimmer w-12 h-8 align-middle" /> : <CountUp value={questions.length} />}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            Ready for timed mocks
          </div>
        </Link>
        </TiltCard>
        </div>

        <div className="anim-fade-up anim-delay-4">
        <TiltCard className="surface-card h-full">
        <Link
          href={mySentMaterials.length > 0 ? "/app/materials?filter=mine" : "/app/contribute"}
          className="p-5 flex flex-col justify-between h-full"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              My Sent Items
            </span>
            <Send className="w-4 h-4 shrink-0" style={{ color: "var(--sage)" }} />
          </div>
          <div className="font-mono-code text-3xl font-bold mt-2">
            {loading ? <span className="skeleton-shimmer w-12 h-8 align-middle" /> : <CountUp value={myTotalSent} />}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {mySentMaterials.length} File{mySentMaterials.length !== 1 ? "s" : ""} ·{" "}
            {mySentQuestions.length} PQ{mySentQuestions.length !== 1 ? "s" : ""}
          </div>
        </Link>
        </TiltCard>
        </div>

        <div className="anim-fade-up anim-delay-5 col-span-2 sm:col-span-1">
        <TiltCard className="surface-card h-full">
        <a
          href="#study-history"
          className="p-5 flex flex-col justify-between h-full"
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="font-mono-code text-[11px] uppercase tracking-wider"
              style={{ color: "var(--ink-muted)" }}
            >
              CBT Attempts
            </span>
            <Trophy className="w-4 h-4 shrink-0" style={{ color: "var(--amber)" }} />
          </div>
          <div className="flex items-center justify-between gap-2 mt-2">
            <div className="font-mono-code text-3xl font-bold">
              {loading ? <span className="skeleton-shimmer w-12 h-8 align-middle" /> : <CountUp value={sessions.length} />}
            </div>
            {avgScore !== null && (
              <ProgressRing percent={avgScore} size={40} stroke={4} color="var(--amber)">
                <span className="font-mono-code text-[9px] font-bold">{avgScore}%</span>
              </ProgressRing>
            )}
          </div>
          <div className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
            {avgScore !== null ? `Avg accuracy: ${avgScore}%` : "No attempts yet"}
          </div>
        </a>
        </TiltCard>
        </div>
      </div>

      {/* Continue Studying — What You Last Opened */}
      <section className="surface-card p-6 space-y-4 anim-fade-up anim-delay-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold">
              Continue Studying
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
              Pick up right where you left off from your last opened course folders, PDFs, or CBT mocks.
            </p>
          </div>
          <Link
            href="/app/materials"
            className="font-mono-code text-xs inline-flex items-center gap-1"
            style={{ color: "var(--sage)" }}
          >
            Browse Course Libraries <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {recentItems.length === 0 ? (
          <div
            className="surface-inset p-6 flex flex-wrap items-center justify-between gap-4"
            style={{ border: "1px dashed var(--paper-ruled)" }}
          >
            <div className="space-y-1 max-w-lg">
              <div className="font-semibold text-sm">Nothing opened yet today</div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Open a course folder inside the Library (such as <strong>CHM 101</strong> or{" "}
                <strong>MTH 101</strong>) or start a quick CBT mock — your latest items will stay pinned here.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/app/materials" className="btn-ink text-xs py-2">
                <FolderOpen className="w-3.5 h-3.5" /> Open Library
              </Link>
              <Link href="/app/cbt" className="btn-outline text-xs py-2">
                <Clock className="w-3.5 h-3.5" /> Start CBT
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {recentItems.map((item, idx) => (
              <TiltCard
                key={`${item.kind}-${item.id || item.course}-${idx}`}
                className="surface-inset h-full"
                maxTilt={3}
              >
              <button
                type="button"
                onClick={() => openRecentItem(item)}
                className="w-full h-full p-4 text-left flex flex-col justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 w-full">
                  <span
                    className="font-mono-code text-[10px] font-semibold uppercase px-2 py-0.5 rounded-xs"
                    style={{
                      backgroundColor:
                        item.kind === "cbt"
                          ? "var(--amber-light)"
                          : "var(--sage-light)",
                      color: item.kind === "cbt" ? "var(--amber)" : "var(--sage)",
                    }}
                  >
                    {item.kind === "cbt"
                      ? "CBT"
                      : item.kind === "course"
                      ? "Folder"
                      : item.badge || "PDF"}
                  </span>
                  <span
                    className="font-mono-code text-[10px]"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {formatRelativeTime(item.openedAt)}
                  </span>
                </div>

                <div>
                  <div className="font-semibold text-sm line-clamp-2">
                    {item.title}
                  </div>
                  <div
                    className="font-mono-code text-[11px] mt-1"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {item.course} · {item.level}L
                  </div>
                </div>

                <div
                  className="text-xs font-medium inline-flex items-center gap-1"
                  style={{ color: "var(--sage)" }}
                >
                  {item.kind === "file" ? (
                    <>
                      <Eye className="w-3.5 h-3.5" /> Resume Reading
                    </>
                  ) : (
                    <>
                      Open <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </div>
              </button>
              </TiltCard>
            ))}
          </div>
        )}
      </section>

      {/* 2-Column Weekly Streak & Recent Study History */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Weekly Streak Consistency */}
        <section
          id="study-streak"
          className="surface-card p-6 lg:col-span-5 flex flex-col justify-between gap-5 scroll-mt-20"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif-editorial text-xl font-semibold">
                Study Streak
              </h2>
              <span
                className="font-mono-code text-xs px-2 py-0.5 rounded-xs"
                style={{
                  backgroundColor:
                    streak.longestStreak > 0
                      ? "var(--amber-light)"
                      : "var(--paper-darker)",
                  color:
                    streak.longestStreak > 0 ? "var(--amber)" : "var(--ink-muted)",
                }}
              >
                Best: {streak.longestStreak} day{streak.longestStreak !== 1 ? "s" : ""}
              </span>
            </div>
            <p className="text-xs mt-1" style={{ color: "var(--ink-muted)" }}>
              Every day you read a course PDF, open a study folder, or finish a CBT mock counts toward your streak.
            </p>
            <div className="flex items-center gap-3 mt-3">
              <ProgressRing
                percent={(streak.last7Days.filter((d) => d.count > 0 || d.active).length / 7) * 100}
                size={52}
                stroke={5}
              >
                <span className="font-mono-code text-[11px] font-bold">
                  {streak.last7Days.filter((d) => d.count > 0 || d.active).length}/7
                </span>
              </ProgressRing>
              <div className="text-xs leading-relaxed" style={{ color: "var(--ink-soft)" }}>
                <div className="font-semibold">Weekly consistency goal</div>
                <div style={{ color: "var(--ink-muted)" }}>
                  Study on all 7 days to close the ring.
                </div>
              </div>
            </div>
          </div>

          {/* Active 7-Day Study Activity Bar Chart */}
          <div className="surface-inset p-4 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono-code" style={{ color: "var(--ink-muted)" }}>
              <span>7-DAY ACTIVITY</span>
              <span style={{ color: streak.weeklyTotal > 0 ? "var(--sage)" : "var(--ink-muted)" }}>
                {streak.weeklyTotal} session{streak.weeklyTotal !== 1 ? "s" : ""} this week
              </span>
            </div>

            <div className="relative h-32 flex items-end justify-between gap-2 pt-5">
              {/* Subtle reference lines */}
              <div
                className="pointer-events-none absolute inset-x-0 top-5 border-t border-dashed"
                style={{ borderColor: "var(--paper-ruled)" }}
              />
              <div
                className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed"
                style={{ borderColor: "var(--paper-ruled)" }}
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 border-t"
                style={{ borderColor: "var(--paper-ruled)" }}
              />

              {streak.last7Days.map((day, idx) => {
                const heightPct =
                  day.count > 0
                    ? Math.max(18, Math.round((day.count / maxDailyCount) * 100))
                    : 8;
                const isSelected = selectedDay?.dateKey === day.dateKey;
                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => setSelectedDayKey(day.dateKey)}
                    onMouseEnter={() => setSelectedDayKey(day.dateKey)}
                    className="relative z-10 flex-1 h-full flex flex-col items-center justify-end group cursor-pointer focus:outline-none"
                    title={`${day.dateKey}: ${day.count} study action${day.count !== 1 ? "s" : ""}`}
                    aria-pressed={isSelected}
                  >
                    <span
                      className="font-mono-code text-[10px] font-semibold mb-1 transition-all"
                      style={{
                        color: isSelected
                          ? "var(--ink)"
                          : day.isToday
                          ? "var(--amber)"
                          : day.count > 0
                          ? "var(--sage)"
                          : "var(--ink-faint)",
                        opacity: isSelected || day.count > 0 ? 1 : 0.45,
                        transform: isSelected ? "scale(1.1)" : "scale(1)",
                      }}
                    >
                      {day.count > 0 ? day.count : "0"}
                    </span>
                    <div
                      className="w-full max-w-[34px] rounded-t-[3px] anim-bar-rise transition-all duration-300 ease-out"
                      style={{
                        height: `${heightPct}%`,
                        animationDelay: `${idx * 65}ms`,
                        backgroundColor:
                          day.count > 0
                            ? day.isToday
                              ? "var(--amber)"
                              : "var(--sage)"
                            : isSelected
                            ? "var(--ink-faint)"
                            : "var(--paper-ruled)",
                        boxShadow: isSelected
                          ? "0 0 0 2px var(--paper-bright), 0 0 0 3.5px var(--ink)"
                          : "none",
                      }}
                    />
                  </button>
                );
              })}
            </div>

            {selectedDay && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xs font-mono-code text-[11px] transition-all"
                style={{
                  backgroundColor: "var(--paper-bright)",
                  border: "1px solid var(--paper-ruled)",
                  color: "var(--ink-soft)",
                }}
              >
                <span>
                  <strong>{selectedDay.isToday ? "Today" : selectedDay.label}</strong>{" "}
                  ({selectedDay.dateKey})
                </span>
                <span
                  style={{
                    color:
                      selectedDay.count > 0
                        ? selectedDay.isToday
                          ? "var(--amber)"
                          : "var(--sage)"
                        : "var(--ink-muted)",
                  }}
                >
                  {selectedDay.count > 0
                    ? `${selectedDay.count} study session${selectedDay.count !== 1 ? "s" : ""} logged`
                    : "No activity logged"}
                </span>
              </div>
            )}

            <div className="grid grid-cols-7 gap-2 text-center">
              {streak.last7Days.map((day) => (
                <div
                  key={`lbl-${day.dateKey}`}
                  className="font-mono-code text-[10px]"
                  style={{
                    color: day.isToday ? "var(--ink)" : "var(--ink-muted)",
                    fontWeight: day.isToday ? 700 : 400,
                  }}
                >
                  {day.isToday ? "Today" : day.label}
                </div>
              ))}
            </div>
          </div>

          <div className="surface-inset p-3.5 text-xs" style={{ color: "var(--ink-soft)" }}>
            {streak.activeToday
              ? "Great consistency — today is logged on your study streak."
              : "Tip: Open one past-question PDF or complete a 5-question CBT sprint to light up today."}
          </div>
        </section>

        {/* Recent CBT & Exam History */}
        <section
          id="study-history"
          className="surface-card p-6 lg:col-span-7 flex flex-col gap-4 scroll-mt-20"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4" style={{ color: "var(--sage)" }} />
              <h2 className="font-serif-editorial text-xl font-semibold">
                Recent CBT History
              </h2>
            </div>
            <Link
              href="/app/cbt"
              className="font-mono-code text-xs"
              style={{ color: "var(--sage)" }}
            >
              Launch CBT →
            </Link>
          </div>

          {sessions.length === 0 ? (
            <div
              className="surface-inset p-6 flex-1 flex flex-col items-center justify-center text-center space-y-2.5"
              style={{ border: "1px dashed var(--paper-ruled)" }}
            >
              <Clock className="w-6 h-6" style={{ color: "var(--ink-faint)" }} />
              <div className="font-semibold text-sm">No CBT sessions recorded yet</div>
              <p className="text-xs max-w-sm" style={{ color: "var(--ink-muted)" }}>
                Take a timed mock or self-paced practice test in CHM 101, MTH 101, PHY 101, or GST courses to track your exam readiness here.
              </p>
              <Link href="/app/cbt" className="btn-sage text-xs py-1.5 mt-1">
                Start First Mock Test
              </Link>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sessions.slice(0, 5).map((s) => {
                const pct = Math.round((s.score / Math.max(1, s.total)) * 100);
                return (
                  <div
                    key={s.id}
                    className="surface-inset p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-semibold text-sm">
                        {s.course} ({s.level}L)
                      </div>
                      <div
                        className="font-mono-code text-[11px] mt-0.5"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {new Date(s.createdAt).toLocaleDateString()} ·{" "}
                        {s.score}/{s.total} correct
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className="font-mono-code text-sm font-bold"
                        style={{
                          color:
                            pct >= 70
                              ? "var(--sage)"
                              : pct >= 50
                              ? "var(--amber)"
                              : "var(--red)",
                        }}
                      >
                        {pct}%
                      </span>
                      <Link
                        href={`/app/cbt?course=${encodeURIComponent(s.course)}`}
                        className="btn-outline text-[11px] py-1 px-2.5"
                      >
                        Retake
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Compact Quick-Access Course Folders (Uncongested — max 4) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-editorial text-2xl font-semibold">
              Quick Access Course Folders
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
              All PDFs, lecture notes, and past questions are grouped neatly inside their course libraries.
            </p>
          </div>
          <Link href="/app/materials" className="btn-outline text-xs py-1.5">
            View All {courseMap.size} Course Libraries <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="surface-card p-5 h-28 animate-pulse" />
            ))}
          </div>
        ) : topCourses.length === 0 ? (
          <div className="surface-card p-7 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <FileText className="w-6 h-6 shrink-0" style={{ color: "var(--amber)" }} />
              <div>
                <div className="font-serif-editorial text-lg font-semibold">
                  {activeLevel !== "100"
                    ? `${activeLevel} Level Course Libraries — Coming Soon`
                    : "No course folders yet"}
                </div>
                <p className="text-xs mt-0.5" style={{ color: "var(--ink-muted)" }}>
                  {activeLevel !== "100"
                    ? "100 Level First Semester is live first. Upper-level departmental packs are rolling out next."
                    : "Contribute a past-question PDF or lecture note to create your first course folder."}
                </p>
              </div>
            </div>
            <Link href="/app/contribute" className="btn-ink text-xs">
              Contribute Early
            </Link>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {topCourses.map((c) => (
              <Link
                key={`${c.level}-${c.course}`}
                href={`/app/materials?course=${encodeURIComponent(c.course)}`}
                className="surface-card p-5 flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between">
                  <span
                    className="font-mono-code text-[11px] font-semibold px-2 py-0.5 rounded-xs"
                    style={{
                      backgroundColor: "var(--sage-light)",
                      color: "var(--sage)",
                    }}
                  >
                    {c.level}L
                  </span>
                  <FolderOpen className="w-4 h-4" style={{ color: "var(--ink-muted)" }} />
                </div>
                <div>
                  <div className="font-semibold text-base">{c.course}</div>
                  <div
                    className="text-xs line-clamp-1 mt-0.5"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {getCourseSubtitle(c.course)}
                  </div>
                </div>
                <div
                  className="font-mono-code text-[11px] pt-2"
                  style={{
                    borderTop: "1px solid var(--paper-ruled)",
                    color: "var(--sage)",
                  }}
                >
                  {c.files} File{c.files !== 1 ? "s" : ""} · {c.questions} CBT Q
                  {c.questions !== 1 ? "s" : ""} →
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <MaterialPreviewModal
        material={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
