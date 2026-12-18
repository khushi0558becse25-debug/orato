import { describe, it, expect } from "vitest";
import { buildReportPdf } from "../src/lib/pdf";
import { computeMetrics } from "../src/lib/metrics";
import type { FullReport } from "../src/lib/data";

const text = "Hello everyone, um, today we talk about schools — “quality” matters.";
const report: FullReport = {
  session: {
    id: "s1",
    format: "Speech",
    topic: "The Future of Education",
    duration_seconds: 95,
    created_at: "2026-12-14T10:00:00Z",
  },
  scores: [
    { category: "overall", score: 68, basis: "ai", explanation: "Weighted average." },
    {
      category: "delivery",
      score: 74,
      basis: "measured",
      explanation: "Starts at 100. Pace fine.",
    },
    { category: "content", score: 62, basis: "ai", explanation: "Relevant but thin." },
    { category: "structure", score: 55, basis: "ai", explanation: "No conclusion." },
    { category: "vocabulary_language", score: 70, basis: "ai", explanation: "Good range." },
    { category: "confidence_communication", score: 66, basis: "ai", explanation: "Some hedging." },
  ],
  measured: computeMetrics(text, 95, null),
  report: {
    headline: "Clear but unfocused",
    summary: "UNIQUE-SUMMARY-TEXT",
    vocabulary_language: { score: 70, explanation: "Good range.", evidence: ["quality matters"] },
    content: { score: 62, explanation: "Thin.", evidence: [] },
    structure: { score: 55, explanation: "No conclusion.", evidence: [] },
    confidence_communication: { score: 66, explanation: "Hedging.", evidence: [] },
    strengths: ["Clear opening"],
    weaknesses: [
      {
        issue: "No conclusion",
        evidence: "so yeah",
        fix: "Close with a takeaway",
        betterVersion: "In short, invest in teachers.",
      },
    ],
    exercises: ["Practise 30s closings"],
    improvedSpeech: "Improved.",
    nextPracticePlan: "Two drills.",
  },
  transcript: { text, words: null, source: "stt" },
  previous: [],
};

describe("PDF export", () => {
  it("is a real text PDF containing the report data", async () => {
    const doc = await buildReportPdf(report);
    const raw = Buffer.from(doc.output("arraybuffer") as ArrayBuffer).toString("latin1");
    expect(raw.startsWith("%PDF")).toBe(true);
    for (const needle of [
      "ORATO",
      "UNIQUE-SUMMARY-TEXT",
      "68/100",
      "Starts at 100",
      "No conclusion",
      "Hello everyone",
      "Speech: The Future of Education",
    ])
      expect(raw).toContain(needle);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });
});
