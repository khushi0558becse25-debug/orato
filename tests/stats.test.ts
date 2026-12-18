import { describe, it, expect } from "vitest";
import {
  dashboardStats,
  streak,
  unlockedAchievements,
  periodSummary,
  type SessionSummary,
} from "../src/lib/stats";

const now = new Date("2026-12-14T12:00:00");
const mk = (
  daysAgo: number,
  overall: number | null,
  extra: Partial<SessionSummary> = {},
): SessionSummary => ({
  id: String(Math.random()),
  format: "Speech",
  topic: "The Future of Education",
  durationSeconds: 120,
  createdAt: new Date(+now - daysAgo * 864e5).toISOString(),
  overall,
  scores:
    overall === null
      ? {}
      : {
          overall,
          delivery: overall - 10,
          content: overall + 5,
          structure: overall,
          vocabulary_language: overall,
          confidence_communication: overall,
        },
  wpm: 140,
  fillerRate: 2,
  fillerTotal: 3,
  longPauses: 0,
  ...extra,
});

describe("stats", () => {
  it("returns empty-state values for no sessions", () => {
    const s = dashboardStats([], now);
    expect(s.total).toBe(0);
    expect(s.latest).toBeNull();
    expect(s.average).toBeNull();
    expect(s.streak).toBe(0);
  });
  it("computes streak, totals and weakest category from real rows", () => {
    const rows = [mk(0, 70), mk(1, 60), mk(2, 80), mk(10, 50)];
    const s = dashboardStats(rows, now);
    expect(s.total).toBe(4);
    expect(s.streak).toBe(3);
    expect(s.totalMinutes).toBe(8);
    expect(s.weakest?.[0]).toBe("delivery");
    expect(s.recommendation.format).toBe("Impromptu");
    expect(s.thisWeek).toBe(3);
  });
  it("keeps the streak alive when today has no session yet", () => {
    expect(streak([mk(1, 50).createdAt, mk(2, 50).createdAt], now)).toBe(2);
    expect(streak([mk(3, 50).createdAt], now)).toBe(0);
  });
  it("unlocks achievements only when earned", () => {
    expect(unlockedAchievements([mk(0, 85)], now).sort()).toEqual(
      ["first_session", "score_80"].sort(),
    );
  });
  it("summarises a period", () => {
    const p = periodSummary([mk(1, 60), mk(40, 90)], 30, now);
    expect(p.sessions).toBe(1);
    expect(p.avgScore).toBe(60);
  });
});
