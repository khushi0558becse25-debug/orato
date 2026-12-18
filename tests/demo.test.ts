// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";

const store: Record<string, string> = {};
(globalThis as any).window = {
  localStorage: {
    getItem: (k: string) => store[k] ?? null,
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  },
};

import {
  analyzeLocally,
  demoCoach,
  demoReport,
  demoReports,
  enableDemo,
  isDemo,
  saveDemoReport,
} from "../src/lib/demo";
import { dashboardStats } from "../src/lib/stats";
import { fetchSessions } from "../src/lib/data";

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k];
});

describe("demo mode", () => {
  it("seeds 8 clearly-labelled sample sessions", async () => {
    enableDemo();
    expect(isDemo()).toBe(true);
    expect(demoReports()).toHaveLength(8);
    expect(demoReports().every((r) => r.report.demoNote.includes("Sample"))).toBe(true);
    const s = dashboardStats(await fetchSessions());
    expect(s.total).toBe(8);
    expect(s.latest).not.toBeNull();
  });
  it("analyses a new transcript locally with measured delivery and transparent rule-based scores", () => {
    enableDemo();
    const r = analyzeLocally({
      format: "Speech",
      topic: "The Future of Education",
      durationSeconds: 60,
      transcript:
        "Today I want to talk about the future of education. First, I think maybe schools matter because teachers inspire people. For example, my teacher changed my life. In conclusion, invest in teachers.",
    });
    expect(r.scores).toHaveLength(6);
    expect(r.scores.find((s) => s.category === "delivery")!.basis).toBe("measured");
    expect(
      r.scores
        .filter((s) => s.category !== "delivery" && s.category !== "overall")
        .every((s) => s.basis === "transcript" && /Rule-based/.test(s.explanation)),
    ).toBe(true);
    expect(r.report.demoNote).toMatch(/not AI/);
    const id = saveDemoReport(r);
    expect(demoReport(id).session.topic).toBe("The Future of Education");
    expect(demoReports()).toHaveLength(9);
  });
  it("offline coach labels itself as non-AI", () => {
    enableDemo();
    expect(demoCoach("what are my weaknesses?")).toMatch(/not AI/);
  });
});
