import { FORMATS } from "./formats";

export const CATEGORIES = [
  "delivery",
  "content",
  "structure",
  "vocabulary_language",
  "confidence_communication",
] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABEL: Record<string, string> = {
  overall: "Overall",
  delivery: "Delivery",
  content: "Content",
  structure: "Structure",
  vocabulary_language: "Language",
  confidence_communication: "Communication",
};

export interface SessionSummary {
  id: string;
  format: string;
  topic: string;
  durationSeconds: number;
  createdAt: string;
  overall: number | null;
  scores: Partial<Record<string, number>>;
  wpm: number | null;
  fillerRate: number | null;
  fillerTotal: number | null;
  longPauses: number | null;
}

export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function streak(dates: string[], now = new Date()): number {
  const days = new Set(dates.map((d) => dayKey(new Date(d))));
  const cur = new Date(now);
  if (!days.has(dayKey(cur))) cur.setDate(cur.getDate() - 1); // today not yet practised: streak may still be alive
  let n = 0;
  while (days.has(dayKey(cur))) {
    n++;
    cur.setDate(cur.getDate() - 1);
  }
  return n;
}

const avg = (xs: number[]) =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

export const NEXT_FORMAT: Record<string, string> = {
  delivery: "Impromptu",
  content: "Debate",
  structure: "Speech",
  vocabulary_language: "Prose",
  confidence_communication: "Interview",
};

export const ACHIEVEMENTS = [
  { code: "first_session", title: "First Words", desc: "Complete your first analysed session." },
  { code: "five_sessions", title: "Getting Warm", desc: "Complete 5 sessions." },
  { code: "ten_sessions", title: "Regular", desc: "Complete 10 sessions." },
  { code: "streak_3", title: "On a Roll", desc: "Practise 3 days in a row." },
  { code: "streak_7", title: "Week Warrior", desc: "Practise 7 days in a row." },
  { code: "score_80", title: "High Scorer", desc: "Score 80 or more overall." },
  { code: "format_explorer", title: "Explorer", desc: "Practise 4 different formats." },
  {
    code: "filler_free",
    title: "Clean Speaker",
    desc: "Finish a session with a filler rate under 1 per 100 words.",
  },
] as const;

export function unlockedAchievements(sessions: SessionSummary[], now = new Date()): string[] {
  const out: string[] = [];
  const n = sessions.length,
    st = streak(
      sessions.map((s) => s.createdAt),
      now,
    );
  if (n >= 1) out.push("first_session");
  if (n >= 5) out.push("five_sessions");
  if (n >= 10) out.push("ten_sessions");
  if (st >= 3) out.push("streak_3");
  if (st >= 7) out.push("streak_7");
  if (sessions.some((s) => (s.overall ?? 0) >= 80)) out.push("score_80");
  if (new Set(sessions.map((s) => s.format)).size >= 4) out.push("format_explorer");
  if (sessions.some((s) => s.fillerRate !== null && s.fillerRate < 1 && s.fillerTotal !== null))
    out.push("filler_free");
  return out;
}

export function dashboardStats(sessions: SessionSummary[], now = new Date()) {
  const sorted = [...sessions].sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  const scored = sorted.filter((s) => s.overall !== null);
  const catAvg: Record<string, number> = {};
  for (const c of CATEGORIES) {
    const v = avg(scored.map((s) => s.scores[c]).filter((x): x is number => typeof x === "number"));
    if (v !== null) catAvg[c] = v;
  }
  const ranked = Object.entries(catAvg).sort((a, b) => b[1] - a[1]);
  const weekAgo = +now - 7 * 864e5,
    twoWeeks = +now - 14 * 864e5,
    monthAgo = +now - 30 * 864e5;
  const inRange = (s: SessionSummary, from: number, to: number) => {
    const t = +new Date(s.createdAt);
    return t >= from && t < to;
  };
  const weakest = ranked.length ? ranked[ranked.length - 1]![0] : null;
  const recFormat = weakest ? NEXT_FORMAT[weakest]! : "Speech";
  const used = new Set(sessions.filter((s) => s.format === recFormat).map((s) => s.topic));
  const fmt = FORMATS.find((f) => f.name === recFormat)!;
  const todayKey = dayKey(now);
  return {
    total: sessions.length,
    totalMinutes: Math.round(sessions.reduce((a, s) => a + s.durationSeconds, 0) / 60),
    latest: scored.length ? scored[scored.length - 1]!.overall : null,
    average: avg(scored.map((s) => s.overall!)),
    streak: streak(
      sessions.map((s) => s.createdAt),
      now,
    ),
    thisWeek: sessions.filter((s) => inRange(s, weekAgo, +now + 1)).length,
    lastWeek: sessions.filter((s) => inRange(s, twoWeeks, weekAgo)).length,
    thisMonth: sessions.filter((s) => inRange(s, monthAgo, +now + 1)).length,
    avgThisWeek: avg(scored.filter((s) => inRange(s, weekAgo, +now + 1)).map((s) => s.overall!)),
    avgLastWeek: avg(scored.filter((s) => inRange(s, twoWeeks, weekAgo)).map((s) => s.overall!)),
    todaySeconds: sessions
      .filter((s) => dayKey(new Date(s.createdAt)) === todayKey)
      .reduce((a, s) => a + s.durationSeconds, 0),
    categoryAverages: catAvg,
    strongest: ranked[0] ?? null,
    weakest: ranked.length > 1 ? ranked[ranked.length - 1]! : null,
    recommendation: {
      format: recFormat,
      topic: fmt.topics.find((t) => !used.has(t)) ?? fmt.topics[0]!,
      reason: weakest
        ? `Your lowest category is ${CATEGORY_LABEL[weakest]}.`
        : "A great first format to start with.",
    },
    trend: scored.map((s) => ({
      date: s.createdAt,
      overall: s.overall!,
      wpm: s.wpm,
      fillerRate: s.fillerRate,
    })),
  };
}

export function periodSummary(sessions: SessionSummary[], days: number, now = new Date()) {
  const from = +now - days * 864e5;
  const rows = sessions.filter((s) => +new Date(s.createdAt) >= from);
  const scored = rows.filter((s) => s.overall !== null);
  const rate = rows.map((s) => s.fillerRate).filter((x): x is number => x !== null);
  const wpm = rows.map((s) => s.wpm).filter((x): x is number => x !== null);
  return {
    sessions: rows.length,
    minutes: Math.round(rows.reduce((a, s) => a + s.durationSeconds, 0) / 60),
    avgScore: avg(scored.map((s) => s.overall!)),
    avgWpm: avg(wpm),
    avgFillerRate: rate.length
      ? Math.round((rate.reduce((a, b) => a + b, 0) / rate.length) * 10) / 10
      : null,
  };
}

export const performanceLevel = (n: number) =>
  n >= 85
    ? "Outstanding"
    : n >= 70
      ? "Strong"
      : n >= 55
        ? "Developing"
        : n >= 40
          ? "Needs work"
          : "Early stage";
export const scoreColor = (n: number) => (n >= 75 ? "#34d399" : n >= 55 ? "#fbbf24" : "#fb7185");

export function nextPractice(weakestCategory: string | undefined) {
  const format = (weakestCategory && NEXT_FORMAT[weakestCategory]) || "Speech";
  const f = FORMATS.find((x) => x.name === format)!;
  return { format, topic: f.topics[0]! };
}
