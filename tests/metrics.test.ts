import { describe, it, expect } from "vitest";
import { computeMetrics, deliveryScore, overallScore } from "../src/lib/metrics";

const mk = (ws: [string, number, number][]) =>
  ws.map(([word, start, end]) => ({ word, start, end }));

describe("computeMetrics", () => {
  it("measures wpm and pauses from word timestamps", () => {
    const words = mk([
      ["Hello", 0, 0.5],
      ["everyone", 0.6, 1.2],
      ["um", 4.0, 4.3],
      ["today", 4.4, 5],
      ["we", 5.1, 5.3],
      ["we", 5.4, 5.6],
      ["talk", 5.7, 6.5],
    ]);
    const m = computeMetrics("", 7, words);
    expect(m.paceBasis).toBe("word_timestamps");
    expect(m.wordsPerMinute).toBe(Math.round((7 / 6.5) * 60));
    expect(m.pauses?.count).toBe(1);
    expect(m.pauses?.longCount).toBe(1);
    expect(m.fillers.hard.um).toBe(1);
    expect(m.repetitions.count).toBe(1);
  });
  it("does not invent pace or pauses for untimed short text", () => {
    const m = computeMetrics("just a short typed answer", 0, null);
    expect(m.wordsPerMinute).toBeNull();
    expect(m.pauses).toBeNull();
    expect(m.paceBasis).toBe("unavailable");
  });
  it("counts multi-word fillers", () => {
    const m = computeMetrics("you know it was kind of you know fine", 30, null);
    expect(m.fillers.soft["you know"]).toBe(2);
    expect(m.fillers.soft["kind of"]).toBe(1);
  });
});

describe("scoring", () => {
  it("explains delivery penalties", () => {
    const m = computeMetrics("um uh like like so basically it works", 60, null);
    const d = deliveryScore(m);
    expect(d.score).toBeLessThan(100);
    expect(d.explanation).toContain("Starts at 100");
  });
  it("overall is a weighted average", () => {
    expect(
      overallScore({
        delivery: 80,
        vocabulary_language: 80,
        content: 80,
        structure: 80,
        confidence_communication: 80,
      }),
    ).toBe(80);
  });
});
