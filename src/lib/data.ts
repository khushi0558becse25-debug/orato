import { supabase } from "./supabase";
import type { SessionSummary } from "./stats";
import { demoReport, demoReports, isDemo } from "./demo";

type Row = {
  id: string;
  format: string;
  topic: string;
  duration_seconds: number;
  created_at: string;
  performance_scores: { category: string; score: number }[] | null;
  speech_analyses: { measured: any } | { measured: any }[] | null;
};

export function toSummary(r: Row): SessionSummary {
  const scores: Record<string, number> = {};
  for (const s of r.performance_scores ?? []) scores[s.category] = s.score;
  const sa = Array.isArray(r.speech_analyses) ? r.speech_analyses[0] : r.speech_analyses;
  const m = sa?.measured;
  return {
    id: r.id,
    format: r.format,
    topic: r.topic,
    durationSeconds: r.duration_seconds,
    createdAt: r.created_at,
    overall: scores["overall"] ?? null,
    scores,
    wpm: m?.wordsPerMinute ?? null,
    fillerRate: m?.fillers?.ratePer100Words ?? null,
    fillerTotal: m?.fillers?.total ?? null,
    longPauses: m?.pauses?.longCount ?? null,
  };
}

export async function fetchSessions(limit = 500): Promise<SessionSummary[]> {
  if (isDemo()) {
    return demoReports().map((r) => {
      const scores: Record<string, number> = {};
      for (const x of r.scores) scores[x.category] = x.score;
      const m = r.measured;
      return {
        id: r.session.id,
        format: r.session.format,
        topic: r.session.topic,
        durationSeconds: r.session.duration_seconds,
        createdAt: r.session.created_at,
        overall: scores["overall"] ?? null,
        scores,
        wpm: m?.wordsPerMinute ?? null,
        fillerRate: m?.fillers?.ratePer100Words ?? null,
        fillerTotal: m?.fillers?.total ?? null,
        longPauses: m?.pauses?.longCount ?? null,
      };
    });
  }
  const { data, error } = await supabase
    .from("practice_sessions")
    .select(
      "id, format, topic, duration_seconds, created_at, performance_scores(category, score), speech_analyses(measured)",
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Row[]).map(toSummary);
}

export interface FullReport {
  session: {
    id: string;
    format: string;
    topic: string;
    duration_seconds: number;
    created_at: string;
  };
  scores: {
    category: string;
    score: number;
    basis: "measured" | "transcript" | "ai";
    explanation: string;
  }[];
  measured: any;
  report: any;
  transcript: {
    text: string;
    words: { word: string; start: number; end: number }[] | null;
    source: "stt" | "browser" | "typed";
  };
  previous: { id: string; created_at: string; overall: number }[];
}

export async function fetchReport(id: string): Promise<FullReport> {
  if (isDemo()) return demoReport(id);
  const [s, sc, an, tr] = await Promise.all([
    supabase
      .from("practice_sessions")
      .select("id, format, topic, duration_seconds, created_at")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("performance_scores")
      .select("category, score, basis, explanation")
      .eq("session_id", id),
    supabase
      .from("speech_analyses")
      .select("measured, ai_report")
      .eq("session_id", id)
      .maybeSingle(),
    supabase.from("transcripts").select("text, words, source").eq("session_id", id).maybeSingle(),
  ]);
  if (s.error || !s.data) throw new Error("Report not found.");
  if (!an.data || !tr.data) throw new Error("This session has no saved analysis.");
  const { data: prev } = await supabase
    .from("performance_scores")
    .select("score, session_id, created_at")
    .eq("category", "overall")
    .lt("created_at", s.data.created_at)
    .order("created_at", { ascending: false })
    .limit(5);
  return {
    session: s.data,
    scores: (sc.data ?? []) as FullReport["scores"],
    measured: an.data.measured,
    report: an.data.ai_report,
    transcript: tr.data as FullReport["transcript"],
    previous: (prev ?? []).map((p) => ({
      id: p.session_id,
      created_at: p.created_at,
      overall: p.score,
    })),
  };
}

export async function fetchRecurringWeaknesses(limit = 40) {
  if (isDemo())
    return demoReports()
      .flatMap((r) =>
        (r.report.weaknesses ?? []).map((w: { issue: string }) => ({
          issue: w.issue,
          created_at: r.session.created_at,
        })),
      )
      .slice(0, limit);
  const { data } = await supabase
    .from("detailed_feedback")
    .select("issue, created_at")
    .eq("kind", "weakness")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as { issue: string; created_at: string }[];
}
