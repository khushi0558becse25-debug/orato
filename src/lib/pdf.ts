import type { FullReport } from "./data";
import { CATEGORY_LABEL, nextPractice, performanceLevel } from "./stats";

// jsPDF's built-in fonts only cover Latin-1; map common punctuation and replace anything else.

const clean = (t: unknown) =>
  String(t ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\u00FF]/g, "?");

export async function buildReportPdf(r: FullReport) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: false });
  const W = doc.internal.pageSize.getWidth(),
    H = doc.internal.pageSize.getHeight(),
    M = 48,
    CW = W - M * 2;
  let y = 0;
  const page = () => {
    doc.addPage();
    y = M;
  };
  const need = (h: number) => {
    if (y + h > H - M) page();
  };
  const text = (
    t: string,
    o: {
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
      gap?: number;
      indent?: number;
    } = {},
  ) => {
    doc.setFont("helvetica", o.bold ? "bold" : "normal");
    doc.setFontSize(o.size ?? 10);
    doc.setTextColor(...(o.color ?? [30, 34, 52]));
    const lines = doc.splitTextToSize(clean(t), CW - (o.indent ?? 0)) as string[];
    const lh = (o.size ?? 10) * 1.4;
    for (const ln of lines) {
      need(lh);
      doc.text(ln, M + (o.indent ?? 0), y + (o.size ?? 10));
      y += lh;
    }
    y += o.gap ?? 4;
  };
  const h2 = (t: string) => {
    need(40);
    y += 8;
    doc.setDrawColor(139, 92, 246);
    doc.setLineWidth(1.5);
    doc.line(M, y, M + 28, y);
    y += 8;
    text(t, { size: 14, bold: true, color: [76, 29, 149], gap: 6 });
  };

  // Branded header
  doc.setFillColor(15, 20, 40);
  doc.rect(0, 0, W, 86, "F");
  doc.setFillColor(124, 58, 237);
  doc.rect(0, 86, W / 2, 4, "F");
  doc.setFillColor(6, 182, 212);
  doc.rect(W / 2, 86, W / 2, 4, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(26);
  doc.text("ORATO", M, 48);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("Speak better. Perform stronger.", M, 66);
  doc.setFontSize(10);
  doc.text("Speech Analysis Report", W - M, 48, { align: "right" });
  doc.text(new Date(r.session.created_at).toLocaleString(), W - M, 66, { align: "right" });
  y = 112;

  const overall = r.scores.find((s) => s.category === "overall")?.score ?? 0;
  text(`${r.session.format}: ${r.session.topic}`, { size: 16, bold: true, gap: 2 });
  text(`Duration ${Math.round(r.session.duration_seconds)}s`, { color: [100, 106, 130], gap: 8 });
  text(`Overall score: ${overall}/100 (${performanceLevel(overall)})`, {
    size: 20,
    bold: true,
    color: [124, 58, 237],
    gap: 4,
  });
  text(r.report.headline, { bold: true });
  text(r.report.summary, { gap: 8 });

  h2("Scores");
  for (const s of r.scores.filter((x) => x.category !== "overall")) {
    need(46);
    text(
      `${CATEGORY_LABEL[s.category] ?? s.category}: ${s.score}/100  [${s.basis === "measured" ? "measured" : "AI assessment of transcript"}]`,
      { bold: true, gap: 1 },
    );
    doc.setFillColor(230, 232, 245);
    doc.rect(M, y, CW, 6, "F");
    doc.setFillColor(124, 58, 237);
    doc.rect(M, y, (CW * s.score) / 100, 6, "F");
    y += 12;
    text(s.explanation, { size: 9, color: [90, 96, 120], gap: 6 });
  }

  const m = r.measured;
  h2("Delivery (directly measured)");
  const rows: string[] = [
    `Words: ${m.wordCount}   Duration: ${Math.round(m.durationSeconds)}s`,
    `Speaking pace: ${m.wordsPerMinute === null ? "unavailable" : `${m.wordsPerMinute} words/min (${m.paceBasis === "word_timestamps" ? "from word timestamps" : "from total duration, includes silence"})`}`,
    `Pauses: ${m.pauses ? `${m.pauses.count} pauses of ${m.pauses.thresholdSeconds}s or more, ${m.pauses.longCount} long (${m.pauses.longThresholdSeconds}s or more), longest ${m.pauses.longest}s` : "unavailable (no word timestamps)"}`,
    `Filler words: ${m.fillers.total} (${m.fillers.ratePer100Words} per 100 words)`,
    `Repeated words: ${m.repetitions.count}${m.repetitions.examples.length ? ` (e.g. ${m.repetitions.examples.join(", ")})` : ""}`,
  ];
  rows.forEach((x) => text(x, { gap: 2 }));
  (m.limitations as string[]).forEach((x) =>
    text(`Note: ${x}`, { size: 8.5, color: [120, 124, 145], gap: 1 }),
  );

  if (m.body) {
    h2("Body language (camera estimate)");
    [
      ...m.body.metrics.map((x: string[]) => x.join(": ")),
      ...m.body.observations,
      ...m.body.suggestions.map((x: string) => `Suggestion: ${x}`),
    ].forEach((x: string) => text(x, { gap: 2 }));
  }

  for (const [key, title] of [
    ["content", "Content"],
    ["structure", "Structure"],
    ["vocabulary_language", "Language"],
    ["confidence_communication", "Communication and confidence (from wording only)"],
  ] as const) {
    const c = r.report[key];
    if (!c) continue;
    h2(`${title} - ${c.score}/100`);
    text(c.explanation);
    (c.evidence ?? []).forEach((e: string) =>
      text(`"${e}"`, { size: 9, color: [90, 96, 120], indent: 10, gap: 2 }),
    );
  }

  h2("Strengths");
  (r.report.strengths ?? []).forEach((s: string) => text(`+ ${s}`, { gap: 2 }));
  h2("What to improve");
  (r.report.weaknesses ?? []).forEach((w: any, i: number) => {
    text(`${i + 1}. ${w.issue}`, { bold: true, gap: 1 });
    text(`Evidence: "${w.evidence}"`, { size: 9, indent: 10, gap: 1 });
    text(`Fix: ${w.fix}`, { indent: 10, gap: 1 });
    text(`Better: "${w.betterVersion}"`, { indent: 10, color: [5, 120, 90], gap: 6 });
  });

  h2("Improvement plan");
  const low = r.scores
    .filter((s) => s.category !== "overall")
    .sort((a, b) => a.score - b.score)
    .slice(0, 3);
  text(`Top areas: ${low.map((s) => `${CATEGORY_LABEL[s.category]} (${s.score})`).join(", ")}`, {
    bold: true,
  });
  (r.report.exercises ?? []).forEach((x: string) => text(`- ${x}`, { gap: 2 }));
  text(r.report.nextPracticePlan, { gap: 4 });
  const nx = nextPractice(low[0]?.category);
  text(`Suggested next practice: ${nx.format} - "${nx.topic}"`, { bold: true });
  if (r.report.improvedSpeech) {
    h2("Suggested improved version");
    text(r.report.improvedSpeech);
  }

  h2(
    `Transcript (${r.transcript.source === "stt" ? "speech-to-text" : r.transcript.source === "browser" ? "browser recognition" : "typed"})`,
  );
  text(r.transcript.text, { size: 9 });

  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140, 144, 165);
    doc.text(`ORATO - Speak better. Perform stronger.   Page ${i} of ${n}`, W / 2, H - 22, {
      align: "center",
    });
  }
  return doc;
}

export async function downloadReportPdf(r: FullReport) {
  const doc = await buildReportPdf(r);
  doc.save(
    `ORATO-report-${r.session.format.replace(/\W+/g, "-")}-${r.session.created_at.slice(0, 10)}.pdf`,
  );
}
