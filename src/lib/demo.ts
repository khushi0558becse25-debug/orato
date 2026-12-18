// Demo mode: everything is stored in this browser's localStorage. No account, no server, no AI.
// All data here is clearly labelled as sample/demo data in the UI.
import { computeMetrics, deliveryScore, overallScore, type TimedWord } from "./metrics";
import { CATEGORIES, nextPractice } from "./stats";
import type { FullReport } from "./data";

const KEY = "orato_demo_v1",
  FLAG = "orato_demo_on",
  COACH = "orato_demo_coach",
  PROFILE = "orato_demo_profile";
const ls = () => (typeof window === "undefined" ? null : window.localStorage);
const read = <T>(k: string, d: T): T => {
  try {
    const v = ls()?.getItem(k);
    return v ? (JSON.parse(v) as T) : d;
  } catch {
    return d;
  }
};
const write = (k: string, v: unknown) => {
  try {
    ls()?.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full or blocked */
  }
};

export const isDemo = () => ls()?.getItem(FLAG) === "1";
export const DEMO_USER = { id: "demo", email: "demo@orato.local" };
export function enableDemo() {
  ls()?.setItem(FLAG, "1");
  if (!read<FullReport[]>(KEY, []).length) write(KEY, seed());
}
export function disableDemo() {
  ls()?.removeItem(FLAG);
}
export function resetDemo() {
  write(KEY, seed());
  ls()?.removeItem(COACH);
}
export const demoProfile = () =>
  read(PROFILE, {
    id: "demo",
    display_name: "Demo User",
    recording_consent: false,
    daily_goal_minutes: 5,
  });
export const saveDemoProfile = (p: unknown) => write(PROFILE, p);

const all = () => read<FullReport[]>(KEY, []);
export const demoReports = () =>
  all().sort((a, b) => +new Date(b.session.created_at) - +new Date(a.session.created_at));
export function demoReport(id: string): FullReport {
  const list = demoReports();
  const i = list.findIndex((r) => r.session.id === id);
  if (i < 0) throw new Error("Report not found.");
  const r = list[i]!;
  return {
    ...r,
    previous: list.slice(i + 1, i + 6).map((p) => ({
      id: p.session.id,
      created_at: p.session.created_at,
      overall: p.scores.find((s) => s.category === "overall")?.score ?? 0,
    })),
  };
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
const HEDGES = [
  "i think",
  "maybe",
  "sort of",
  "kind of",
  "i guess",
  "probably",
  "just",
  "i hope",
  "hopefully",
];
const TRANSITIONS = [
  "first",
  "second",
  "third",
  "finally",
  "however",
  "because",
  "therefore",
  "for example",
  "for instance",
  "in conclusion",
  "to sum up",
  "in short",
  "another",
  "next",
];
const OPENERS = [
  "today",
  "i want to",
  "i'd like to",
  "let me",
  "i will talk",
  "good morning",
  "good afternoon",
  "hello",
  "my topic",
];
const CLOSERS = [
  "in conclusion",
  "to sum up",
  "in short",
  "to conclude",
  "finally",
  "the takeaway",
  "thank you",
];
const count = (text: string, list: string[]) =>
  list.reduce((n, p) => n + (text.toLowerCase().split(p).length - 1), 0);

/** Rule-based, transparent analysis used only in demo mode. Not AI. */
export function analyzeLocally(inp: {
  format: string;
  topic: string;
  transcript: string;
  durationSeconds: number;
  words?: TimedWord[];
  body?: import("./vision").BodyReport;
}): FullReport {
  const text = inp.transcript.trim();
  const lower = text.toLowerCase();
  const m = computeMetrics(text, inp.durationSeconds, inp.words ?? null);
  const del = deliveryScore(m);
  const sents = sentences(text);
  const toks = lower
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}']/gu, ""))
    .filter(Boolean);
  const ttr = toks.length ? new Set(toks).size / toks.length : 0;
  const avgLen = sents.length ? toks.length / sents.length : toks.length;
  const lang = clamp(
    45 + ttr * 55 - (avgLen > 30 ? (avgLen - 30) * 1.2 : 0) - m.repetitions.count * 2,
  );
  const hasIntro = OPENERS.some((o) => lower.slice(0, 220).includes(o));
  const hasClose = CLOSERS.some((c) => lower.slice(-260).includes(c));
  const trans = Math.min(4, count(lower, TRANSITIONS));
  const struct = Math.min(90, clamp(35 + (hasIntro ? 18 : 0) + (hasClose ? 18 : 0) + trans * 7));
  const topicWords = inp.topic
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 3);
  const hits = topicWords.filter((w) => lower.includes(w)).length;
  const examples = count(lower, ["for example", "for instance", "such as", "like when", "once "]);
  const content = clamp(
    30 +
      Math.min(25, toks.length / 8) +
      (topicWords.length ? (hits / topicWords.length) * 20 : 10) +
      Math.min(3, examples) * 8,
  );
  const hedges = count(lower, HEDGES);
  const hedgeRate = toks.length ? (hedges / toks.length) * 100 : 0;
  const conf = clamp(92 - hedgeRate * 7 - m.fillers.ratePer100Words * 2);
  const scores: Record<string, number> = {
    delivery: del.score,
    content,
    structure: struct,
    vocabulary_language: lang,
    confidence_communication: conf,
  };
  const overall = overallScore(scores as never);
  const quoteWith = (list: string[]) =>
    sents.find((s) => list.some((p) => s.toLowerCase().includes(p))) ?? "";
  const weaknesses: { issue: string; evidence: string; fix: string; betterVersion: string }[] = [];
  if (hedges > 1)
    weaknesses.push({
      issue: "Hedging language weakens your message",
      evidence: quoteWith(HEDGES),
      fix: "State the point directly; drop 'I think', 'maybe', 'sort of'.",
      betterVersion:
        quoteWith(HEDGES)
          .replace(/\b(i think|maybe|sort of|kind of|i guess|probably)\b,?\s*/gi, "")
          .trim() || "State the claim directly.",
    });
  if (!hasClose)
    weaknesses.push({
      issue: "No clear conclusion",
      evidence: sents[sents.length - 1] ?? "",
      fix: "Finish with one sentence that restates your main point.",
      betterVersion: "In short, the key point is…",
    });
  if (!hasIntro)
    weaknesses.push({
      issue: "Opening doesn't signal the topic",
      evidence: sents[0] ?? "",
      fix: "Open by naming the topic and what you will cover.",
      betterVersion: `Today I'll talk about ${inp.topic}, and make two points.`,
    });
  if (m.fillers.total > 2)
    weaknesses.push({
      issue: "Filler words",
      evidence: `${m.fillers.total} filler words found`,
      fix: "Replace fillers with a silent pause.",
      betterVersion: "(pause) …",
    });
  if (examples === 0)
    weaknesses.push({
      issue: "No concrete examples",
      evidence: "No 'for example' / 'for instance' found",
      fix: "Add one specific example per main point.",
      betterVersion: "For example, …",
    });
  const strengths: string[] = [];
  if (hasIntro) strengths.push("Clear opening that signals the topic");
  if (hasClose) strengths.push("Ends with a recognisable conclusion");
  if (m.fillers.ratePer100Words < 2) strengths.push("Low filler-word rate");
  if (ttr > 0.6) strengths.push("Varied vocabulary");
  if (!strengths.length) strengths.push("You completed a full attempt — a baseline to improve on");
  const weakest = Object.entries(scores).sort((a, b) => a[1] - b[1])[0]![0];
  const cat = (score: number, explanation: string, evidence: string[] = []) => ({
    score,
    explanation,
    evidence,
  });
  const id = `demo-${Date.now()}`;
  return {
    session: {
      id,
      format: inp.format,
      topic: inp.topic,
      duration_seconds: Math.round(inp.durationSeconds),
      created_at: new Date().toISOString(),
    },
    scores: [
      {
        category: "overall",
        score: overall,
        basis: "transcript",
        explanation:
          "Weighted average: delivery 25%, content 25%, structure 20%, vocabulary & language 15%, confidence & communication 15%.",
      },
      { category: "delivery", score: del.score, basis: "measured", explanation: del.explanation },
      {
        category: "content",
        score: content,
        basis: "transcript",
        explanation: `Rule-based: starts at 30, up to +25 for length (${toks.length} words), up to +20 for topic words used (${hits}/${topicWords.length}), +8 per example (${examples}).`,
      },
      {
        category: "structure",
        score: struct,
        basis: "transcript",
        explanation: `Rule-based: starts at 35; opening signal ${hasIntro ? "+18" : "0"}; closing signal ${hasClose ? "+18" : "0"}; transitions found ${trans} (+7 each, max 4); capped at 90 because rules cannot judge quality.`,
      },
      {
        category: "vocabulary_language",
        score: lang,
        basis: "transcript",
        explanation: `Rule-based: vocabulary variety ${(ttr * 100).toFixed(0)}% unique words, average sentence ${avgLen.toFixed(0)} words, ${m.repetitions.count} repeated word(s); capped at 90 because rules cannot judge quality.`,
      },
      {
        category: "confidence_communication",
        score: conf,
        basis: "transcript",
        explanation: `Rule-based, from wording only: ${hedges} hedging phrase(s) (${hedgeRate.toFixed(1)} per 100 words) and filler rate ${m.fillers.ratePer100Words}/100 words reduce this from 92.`,
      },
    ],
    measured: { ...m, body: inp.body },
    report: {
      demoNote:
        "Demo analysis: delivery is measured from your transcript; the other scores are simple rule-based estimates, not AI judgement. Connect an AI key and log in for full AI feedback.",
      headline: overall >= 70 ? "Solid attempt" : "Room to grow",
      summary: `Overall ${overall}/100. Strongest area: ${Object.entries(scores)
        .sort((a, b) => b[1] - a[1])[0]![0]
        .replace(/_/g, " ")}. Weakest: ${weakest.replace(/_/g, " ")}.`,
      content: cat(content, "Estimated from length, topic-word overlap and example markers."),
      structure: cat(struct, "Estimated from opening, closing and transition words."),
      vocabulary_language: cat(lang, "Estimated from vocabulary variety and sentence length."),
      confidence_communication: cat(
        conf,
        "Estimated from hedging and filler words in the text only.",
      ),
      strengths,
      weaknesses: weaknesses.slice(0, 5),
      exercises: [
        "Record the same topic again, aiming to fix your weakest category.",
        "Write your first and last sentence in advance and memorise them.",
        "Practise replacing every filler with a one-second pause.",
      ],
      improvedSpeech: "",
      nextPracticePlan: `Focus on ${weakest.replace(/_/g, " ")} next. Try ${nextPractice(weakest).format} on "${nextPractice(weakest).topic}".`,
    },
    transcript: { text, words: inp.words ?? null, source: inp.words?.length ? "stt" : "browser" },
    previous: [],
  };
}

export function saveDemoReport(r: FullReport) {
  write(KEY, [...all(), r]);
  return r.session.id;
}

/** Offline, rule-based coach for demo mode. Labelled as such; not an AI. */
export function demoCoach(message: string): string {
  const reps = demoReports();
  const q = message.toLowerCase();
  const avg: Record<string, number> = {};
  for (const c of CATEGORIES) {
    const v = reps
      .map((r) => r.scores.find((s) => s.category === c)?.score)
      .filter((x): x is number => typeof x === "number");
    if (v.length) avg[c] = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  }
  const weakest = Object.entries(avg).sort((a, b) => a[1] - b[1])[0];
  const np = nextPractice(weakest?.[0]);
  const head = "(Demo coach — offline tips, not AI) ";
  if (/weak|recurr|improve/.test(q))
    return (
      head +
      (weakest
        ? `Across your ${reps.length} sessions your lowest category is ${weakest[0].replace(/_/g, " ")} (average ${weakest[1]}). `
        : "") +
      "Check the Progress page for the trend."
    );
  if (/topic|suggest/.test(q)) return `${head}Try ${np.format}: "${np.topic}".`;
  if (/filler|um|uh/.test(q))
    return `${head}Replace each filler with a silent one-second pause. Record 60 seconds on any topic and count fillers, then aim to halve the count.`;
  if (/report|latest|explain/.test(q) && reps[0])
    return `${head}Your latest session (${reps[0].session.format}: ${reps[0].session.topic}) scored ${reps[0].scores.find((s) => s.category === "overall")?.score}. ${reps[0].report.summary ?? ""}`;
  if (/debate/.test(q))
    return `${head}For a debate: state your side in one sentence, give two arguments with one example each, answer the strongest counter-argument, then restate your side.`;
  if (/speech|prepare/.test(q))
    return `${head}Use a three-part structure: a hook that names your topic, two or three points each with an example, and a one-sentence takeaway to finish.`;
  return `${head}Ask about weaknesses, a practice topic, filler words, your latest report, speeches or debates. For open-ended coaching, log in with a configured AI key.`;
}
export const demoCoachHistory = () =>
  read<{ role: "user" | "assistant"; content: string }[]>(COACH, []);
export function demoCoachSend(m: string) {
  const a = demoCoach(m);
  write(COACH, [
    ...demoCoachHistory(),
    { role: "user", content: m },
    { role: "assistant", content: a },
  ]);
  return a;
}

// ---------- sample data ----------
function seed(): FullReport[] {
  const plan: [string, string, number, number, number, number, number, number, number][] = [
    // format, topic, daysAgo, delivery, content, structure, language, confidence, wpm
    ["Speech", "Why Communication Matters", 13, 58, 52, 45, 60, 55, 182],
    ["Impromptu", "Describe your ideal weekend", 11, 62, 55, 50, 62, 58, 176],
    ["Interview", "Tell me about yourself", 9, 66, 60, 58, 64, 60, 168],
    ["Debate", "Technology Making Us Better?", 7, 68, 64, 60, 66, 64, 160],
    ["Speech", "The Future of Education", 5, 72, 66, 66, 68, 66, 154],
    ["Prose", "A Day I Will Never Forget", 3, 74, 70, 68, 72, 70, 150],
    ["Speech", "A World Without Social Media", 1, 78, 72, 72, 74, 74, 146],
    ["Interview", "Why should we hire you?", 0, 80, 76, 74, 76, 78, 144],
  ];
  const now = Date.now();
  return plan.map(([format, topic, ago, d, c, s, l, cf, wpm], i) => {
    const overall = overallScore({
      delivery: d,
      content: c,
      structure: s,
      vocabulary_language: l,
      confidence_communication: cf,
    });
    const fillers = Math.max(1, 12 - i * 1.4);
    const dur = 110 + i * 6;
    const words = Math.round((wpm * dur) / 60);
    const text = `Sample transcript (demo data). Today I want to talk about ${topic.toLowerCase()}. First, I think it matters because people listen to clear ideas. For example, a short story can change a mind. Second, um, structure helps the audience follow. In conclusion, practise a little every day.`;
    const measured = {
      wordCount: words,
      durationSeconds: dur,
      wordsPerMinute: wpm,
      paceBasis: "total_duration",
      pauses: null,
      fillers: {
        total: Math.round(fillers),
        ratePer100Words: Math.round((fillers / words) * 1000) / 10,
        hard: { um: Math.round(fillers / 2) },
        soft: { like: Math.round(fillers / 2) },
      },
      repetitions: { count: 1, examples: ["we we"] },
      limitations: ["SAMPLE DATA: these numbers are made up for the demo."],
    };
    const ex = (t: string) => `Sample: ${t}`;
    const cat = (score: number, t: string) => ({
      score,
      explanation: ex(t),
      evidence: [] as string[],
    });
    return {
      session: {
        id: `demo-seed-${i}`,
        format,
        topic,
        duration_seconds: dur,
        created_at: new Date(now - ago * 864e5 - i * 1000).toISOString(),
      },
      scores: [
        {
          category: "overall",
          score: overall,
          basis: "ai",
          explanation: "Weighted average. SAMPLE DATA.",
        },
        {
          category: "delivery",
          score: d,
          basis: "measured",
          explanation: ex("delivery score for the demo."),
        },
        {
          category: "content",
          score: c,
          basis: "ai",
          explanation: ex("content score for the demo."),
        },
        {
          category: "structure",
          score: s,
          basis: "ai",
          explanation: ex("structure score for the demo."),
        },
        {
          category: "vocabulary_language",
          score: l,
          basis: "ai",
          explanation: ex("language score for the demo."),
        },
        {
          category: "confidence_communication",
          score: cf,
          basis: "ai",
          explanation: ex("communication score for the demo."),
        },
      ] as FullReport["scores"],
      measured,
      report: {
        demoNote:
          "Sample data: this is a made-up session so you can explore the app. Practise in the studio to create a real demo analysis.",
        headline: "Sample report",
        summary:
          "This is a sample report with made-up numbers, shown so every screen has something to display.",
        content: cat(c, "Sample content feedback."),
        structure: cat(s, "Sample structure feedback."),
        vocabulary_language: cat(l, "Sample language feedback."),
        confidence_communication: cat(cf, "Sample communication feedback."),
        strengths: ["Sample: clear opening"],
        weaknesses: [
          {
            issue: "Sample: filler words",
            evidence: "um",
            fix: "Pause instead of filling.",
            betterVersion: "(pause)",
          },
          {
            issue: "Sample: structure could be tighter",
            evidence: "Second, um, structure helps",
            fix: "State each point in one clean sentence.",
            betterVersion: "Second, structure helps the audience follow.",
          },
        ],
        exercises: ["Sample: practise 30-second closings"],
        improvedSpeech: "",
        nextPracticePlan: "Sample plan: two short drills this week.",
      },
      transcript: { text, words: null, source: "browser" as const },
      previous: [],
    } satisfies FullReport;
  });
}
