export interface RecentStudyItem {
  kind: "file" | "course" | "cbt";
  id?: number;
  title: string;
  course: string;
  level: string;
  badge?: string;
  openedAt: string;
}

export interface StudyActivityData {
  activeDates: string[];
  dailyCounts?: Record<string, number>;
  recentItems: RecentStudyItem[];
}

export const COURSE_DESCRIPTIONS: Record<string, string> = {
  "CHM 101": "General Chemistry I",
  "CHM 107": "Practical Chemistry I",
  "CHM 111": "General Inorganic & Physical Chemistry",
  "CHM 112": "General Organic Chemistry",
  "CHM 121": "Introductory Chemistry",
  "CHM 191": "Practical Chemistry Manual & FAQs",
  "MTH 101": "Elementary Mathematics I",
  "MTH 111": "Algebra & Number Theory",
  "MTH 112": "Coordinate Geometry & Circles",
  "MTH 113": "Vectors, Geometry & Dynamics",
  "PHY 101": "General Physics I (Mechanics)",
  "PHY 107": "General Physics Practical I",
  "PHY 111": "General Physics & Properties of Matter",
  "PHY 113": "Mechanics, Scalars & Vectors",
  "GST 103": "Nigerian Peoples & Culture",
  "GST 110": "Use of English & Communication",
  "GST 111": "Communication in English & Library",
  "GST 112": "Nigerian Peoples & Culture",
  "GST 121": "Use of Library & Study Skills",
  "GET 101": "Engineer in Society & Risk Management",
  "EET 111": "Introduction to Computer Programming (C++ & Python)",
  "MCE 101": "Introduction to Mechatronics & Robotics",
  "100L Timetable": "Semester Lecture & Exam Timetables",
};

export function getCourseSubtitle(course: string): string {
  return COURSE_DESCRIPTIONS[course.trim()] || "Course Archive & Study Materials";
}

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDaysKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return getTodayDateKey(dt);
}

export function computeStreakStats(
  activeDates: string[],
  dailyCounts?: Record<string, number>
): {
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
  weeklyTotal: number;
  last7Days: Array<{
    dateKey: string;
    label: string;
    active: boolean;
    count: number;
    isToday: boolean;
  }>;
} {
  const uniqueSet = new Set(
    (activeDates || []).filter((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d))
  );
  const counts = dailyCounts || {};
  const todayKey = getTodayDateKey();
  const yesterdayKey = addDaysKey(todayKey, -1);
  const activeToday = uniqueSet.has(todayKey) || Number(counts[todayKey] || 0) > 0;

  // Compute current streak (active today OR yesterday keeps streak alive)
  let currentStreak = 0;
  let cursor = activeToday
    ? todayKey
    : uniqueSet.has(yesterdayKey) || Number(counts[yesterdayKey] || 0) > 0
    ? yesterdayKey
    : null;
  while (cursor && (uniqueSet.has(cursor) || Number(counts[cursor] || 0) > 0)) {
    currentStreak += 1;
    cursor = addDaysKey(cursor, -1);
  }

  // Compute longest streak across all recorded dates
  const mergedKeys = new Set<string>(uniqueSet);
  for (const [k, v] of Object.entries(counts)) {
    if (Number(v) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(k)) mergedKeys.add(k);
  }
  const sorted = Array.from(mergedKeys).sort();
  let longestStreak = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      run = 1;
    } else if (addDaysKey(sorted[i - 1], 1) === sorted[i]) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
  }

  // Last 7 days strip (oldest -> today)
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let weeklyTotal = 0;
  const last7Days: Array<{
    dateKey: string;
    label: string;
    active: boolean;
    count: number;
    isToday: boolean;
  }> = [];
  for (let offset = -6; offset <= 0; offset++) {
    const dt = new Date();
    dt.setDate(dt.getDate() + offset);
    const key = getTodayDateKey(dt);
    const rawCount = Number(counts[key] || 0);
    const active = rawCount > 0 || uniqueSet.has(key);
    const count = rawCount > 0 ? rawCount : active ? 1 : 0;
    weeklyTotal += count;
    last7Days.push({
      dateKey: key,
      label: dayLabels[dt.getDay()],
      active,
      count,
      isToday: offset === 0,
    });
  }

  return { currentStreak, longestStreak, activeToday, weeklyTotal, last7Days };
}

export function formatRelativeTime(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return "Recently";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min${diffMin !== 1 ? "s" : ""} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr${diffHr !== 1 ? "s" : ""} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay} days ago`;
  return new Date(ts).toLocaleDateString();
}

const STORAGE_PREFIX = "nifes_study_activity_";

export function readLocalStudyActivity(userId?: string | null): StudyActivityData {
  if (typeof window === "undefined" || !userId) {
    return { activeDates: [], recentItems: [] };
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
    if (!raw) return { activeDates: [], recentItems: [] };
    const parsed = JSON.parse(raw) as Partial<StudyActivityData>;
    return {
      activeDates: Array.isArray(parsed.activeDates) ? parsed.activeDates : [],
      dailyCounts:
        parsed.dailyCounts && typeof parsed.dailyCounts === "object"
          ? parsed.dailyCounts
          : {},
      recentItems: Array.isArray(parsed.recentItems) ? parsed.recentItems : [],
    };
  } catch {
    return { activeDates: [], recentItems: [] };
  }
}

export function writeLocalStudyActivity(userId: string | null | undefined, data: StudyActivityData) {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeActivityItem(
  current: StudyActivityData,
  item: Omit<RecentStudyItem, "openedAt">
): StudyActivityData {
  const todayKey = getTodayDateKey();
  const nextDates = Array.from(new Set([...(current.activeDates || []), todayKey]))
    .sort()
    .slice(-90);

  const nextCounts: Record<string, number> = { ...(current.dailyCounts || {}) };
  nextCounts[todayKey] = Number(nextCounts[todayKey] || 0) + 1;

  // Keep only last 90 days in dailyCounts
  const keepSet = new Set(nextDates);
  for (const key of Object.keys(nextCounts)) {
    if (!keepSet.has(key)) delete nextCounts[key];
  }

  const newEntry: RecentStudyItem = {
    ...item,
    openedAt: new Date().toISOString(),
  };

  const deduped = (current.recentItems || []).filter((existing) => {
    if (existing.kind !== newEntry.kind) return true;
    if (newEntry.id !== undefined && existing.id !== undefined) {
      return existing.id !== newEntry.id;
    }
    return !(
      existing.course.toLowerCase() === newEntry.course.toLowerCase() &&
      existing.title.toLowerCase() === newEntry.title.toLowerCase()
    );
  });

  return {
    activeDates: nextDates,
    dailyCounts: nextCounts,
    recentItems: [newEntry, ...deduped].slice(0, 10),
  };
}

export async function recordStudyActivity(
  userId: string | null | undefined,
  item: Omit<RecentStudyItem, "openedAt">
): Promise<void> {
  if (userId) {
    const local = readLocalStudyActivity(userId);
    const merged = mergeActivityItem(local, item);
    writeLocalStudyActivity(userId, merged);
  }
  try {
    const res = await fetch("/api/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
    if (res.ok && userId) {
      const json = await res.json().catch(() => null);
      if (json?.data) {
        writeLocalStudyActivity(userId, json.data as StudyActivityData);
      }
    }
  } catch {
    // Local cache already updated
  }
}
