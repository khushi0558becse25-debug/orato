export interface TimedWord {
  word: string;
  start: number;
  end: number;
}

export interface MeasuredMetrics {
  wordCount: number;
  durationSeconds: number;
  /** null when timing is not reliable (e.g. typed text) */
  wordsPerMinute: number | null;
  paceBasis: "word_timestamps" | "total_duration" | "unavailable";
  pauses: {
    count: number;
    longCount: number;
    totalSeconds: number;
    longest: number;
    thresholdSeconds: number;
    longThresholdSeconds: number;
  } | null;
  fillers: {
    total: number;
    ratePer100Words: number;
    hard: Record<string, number>;
    soft: Record<string, number>;
  };
  repetitions: { count: number; examples: string[] };
  limitations: string[];
}

export const HARD = ["um", "uh", "uhm", "er", "erm", "hmm", "ah"];
export const SOFT_SINGLE = ["like", "basically", "actually", "literally", "right"];
const SOFT_MULTI = ["you know", "i mean", "sort of", "kind of"];
export const PAUSE_THRESHOLD = 0.7;
export const LONG_PAUSE_THRESHOLD = 2.0;

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
export const tokenize = (text: string) => text.split(/\s+/).map(norm).filter(Boolean);

export function computeMetrics(
  text: string,
  durationSeconds: number,
  words?: TimedWord[] | null,
): MeasuredMetrics {
  const tokens = words?.length ? words.map((w) => norm(w.word)).filter(Boolean) : tokenize(text);
  const wordCount = tokens.length;
  const limitations: string[] = [];

  const hard: Record<string, number> = {};
  const soft: Record<string, number> = {};
  for (const t of tokens) {
    if (HARD.includes(t)) hard[t] = (hard[t] ?? 0) + 1;
    else if (SOFT_SINGLE.includes(t)) soft[t] = (soft[t] ?? 0) + 1;
  }
  const joined = ` ${tokens.join(" ")} `;
  for (const phrase of SOFT_MULTI) {
    const n = joined.split(` ${phrase} `).length - 1;
    if (n) soft[phrase] = n;
  }
  const total =
    Object.values(hard).reduce((a, b) => a + b, 0) + Object.values(soft).reduce((a, b) => a + b, 0);
  limitations.push(
    "Many speech-to-text engines omit 'um'/'uh', so hard-filler counts are a lower bound. Soft fillers (e.g. 'like', 'right') can be legitimate words; treat them as candidates.",
  );

  const examples: string[] = [];
  let repCount = 0;
  for (let i = 1; i < tokens.length; i++) {
    const cur = tokens[i] ?? "";
    if (cur === tokens[i - 1] && cur.length > 1 && !HARD.includes(cur)) {
      repCount++;
      if (examples.length < 5) examples.push(`${cur} ${cur}`);
    }
  }

  let wordsPerMinute: number | null = null;
  let paceBasis: MeasuredMetrics["paceBasis"] = "unavailable";
  let pauses: MeasuredMetrics["pauses"] = null;

  if (words && words.length >= 2) {
    const first = words[0]!,
      last = words[words.length - 1]!;
    const span = last.end - first.start;
    if (span > 5) {
      wordsPerMinute = Math.round((wordCount / span) * 60);
      paceBasis = "word_timestamps";
    }
    let count = 0,
      longCount = 0,
      totalSeconds = 0,
      longest = 0;
    for (let i = 1; i < words.length; i++) {
      const gap = words[i]!.start - words[i - 1]!.end;
      if (gap >= PAUSE_THRESHOLD) {
        count++;
        totalSeconds += gap;
        longest = Math.max(longest, gap);
        if (gap >= LONG_PAUSE_THRESHOLD) longCount++;
      }
    }
    pauses = {
      count,
      longCount,
      totalSeconds: round1(totalSeconds),
      longest: round1(longest),
      thresholdSeconds: PAUSE_THRESHOLD,
      longThresholdSeconds: LONG_PAUSE_THRESHOLD,
    };
    limitations.push(
      "Pauses are gaps between word timestamps from the speech-to-text engine; accuracy depends on that engine.",
    );
  } else if (durationSeconds > 10) {
    wordsPerMinute = Math.round((wordCount / durationSeconds) * 60);
    paceBasis = "total_duration";
    limitations.push(
      "Pace uses total recording length (including silence), and pauses could not be measured because no word timestamps were available.",
    );
  } else {
    limitations.push(
      "Recording too short or untimed: words-per-minute and pauses were not measured.",
    );
  }

  return {
    wordCount,
    durationSeconds,
    wordsPerMinute,
    paceBasis,
    pauses,
    fillers: {
      total,
      ratePer100Words: wordCount ? round1((total / wordCount) * 100) : 0,
      hard,
      soft,
    },
    repetitions: { count: repCount, examples },
    limitations,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Deterministic delivery score with a human-readable derivation. */
export function deliveryScore(m: MeasuredMetrics): { score: number; explanation: string } {
  const parts: string[] = [];
  let score = 100;
  if (m.wordsPerMinute !== null) {
    const w = m.wordsPerMinute;
    const dev = w < 120 ? 120 - w : w > 170 ? w - 170 : 0;
    const pen = Math.min(30, dev * 0.5);
    score -= pen;
    parts.push(`Pace ${w} wpm (target 120–170): ${pen ? `-${Math.round(pen)}` : "no penalty"}.`);
  } else parts.push("Pace not measured: no penalty applied.");
  const fPen = Math.min(30, m.fillers.ratePer100Words * 4);
  score -= fPen;
  parts.push(
    `Fillers ${m.fillers.total} (${m.fillers.ratePer100Words}/100 words, 4 pts each per 100, max 30): -${Math.round(fPen)}.`,
  );
  if (m.pauses) {
    const pPen = Math.min(20, m.pauses.longCount * 5);
    score -= pPen;
    parts.push(
      `${m.pauses.longCount} long pause(s) ≥${m.pauses.longThresholdSeconds}s (5 pts each, max 20): -${pPen}.`,
    );
  }
  const rPen = Math.min(10, m.repetitions.count * 2);
  score -= rPen;
  parts.push(`${m.repetitions.count} immediate repetition(s) (2 pts each, max 10): -${rPen}.`);
  return { score: clamp(score), explanation: `Starts at 100. ${parts.join(" ")}` };
}

export const WEIGHTS = {
  delivery: 0.25,
  vocabulary_language: 0.15,
  content: 0.25,
  structure: 0.2,
  confidence_communication: 0.15,
} as const;

export function overallScore(scores: Record<keyof typeof WEIGHTS, number>) {
  let s = 0;
  for (const k of Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[]) s += scores[k] * WEIGHTS[k];
  return clamp(s);
}
