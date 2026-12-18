import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, EmptyState, ErrorBox, PageHeader, Skeleton, stagger } from "../components/orato/ui";
import { fetchRecurringWeaknesses } from "../lib/data";
import { CATEGORIES, CATEGORY_LABEL, dashboardStats, periodSummary } from "../lib/stats";
import { useSessions } from "../lib/useSessions";

export const Route = createFileRoute("/app/progress")({
  component: Progress,
  head: () => ({ meta: [{ title: "Progress — ORATO" }] }),
});

const tip = {
  contentStyle: {
    background: "#10162a",
    border: "1px solid rgba(255,255,255,.1)",
    borderRadius: 12,
  },
};

function Progress() {
  const q = useSessions();
  const weak = useQuery({ queryKey: ["weak"], queryFn: () => fetchRecurringWeaknesses() });
  const sessions = q.data ?? [];
  const s = useMemo(() => dashboardStats(sessions), [sessions]);
  const week = periodSummary(sessions, 7),
    month = periodSummary(sessions, 30);
  const chrono = useMemo(() => [...sessions].reverse(), [sessions]);
  const fmtD = (d: string) =>
    new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const last = chrono.filter((r) => r.overall !== null).slice(-2);

  if (q.isLoading)
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    );
  if (q.error)
    return <ErrorBox message="Could not load progress." onRetry={() => void q.refetch()} />;
  if (sessions.length === 0)
    return (
      <>
        <PageHeader title="Progress" />
        <EmptyState
          title="Nothing to chart yet"
          body="Progress charts use your saved analyses. Complete a session to start tracking."
          action={
            <Link to="/app/practice" className="o-btn o-btn-primary">
              Practise now
            </Link>
          }
        />
      </>
    );

  const radar = CATEGORIES.map((c) => ({ c: CATEGORY_LABEL[c], v: s.categoryAverages[c] ?? 0 }));
  const recurring = Object.entries(
    (weak.data ?? []).reduce<Record<string, number>>((a, w) => {
      const k = w.issue.trim().toLowerCase();
      a[k] = (a[k] ?? 0) + 1;
      return a;
    }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const chart = (
    title: string,
    key: "overall" | "wpm" | "fillerRate",
    color: string,
    domain?: [number, number],
  ) => (
    <Card>
      <h3 className="mb-3 font-bold">{title}</h3>
      <div className="h-56">
        <ResponsiveContainer>
          <LineChart
            data={chrono.map((r) => ({
              d: fmtD(r.createdAt),
              overall: r.overall,
              wpm: r.wpm,
              fillerRate: r.fillerRate,
            }))}
          >
            <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
            <XAxis dataKey="d" stroke="#8d95b5" fontSize={11} />
            <YAxis stroke="#8d95b5" fontSize={11} domain={domain} />
            <Tooltip {...tip} />
            <Line
              type="monotone"
              dataKey={key}
              stroke={color}
              strokeWidth={2.5}
              dot={{ r: 3 }}
              connectNulls
              animationDuration={1200}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader title="Progress" sub="Built only from your saved analyses." />
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        className="grid gap-4 md:grid-cols-2"
      >
        {[
          ["Last 7 days", week],
          ["Last 30 days", month],
        ].map(([label, p]: any) => (
          <Card key={label}>
            <h3 className="mb-3 font-bold">{label}</h3>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
              {[
                ["Sessions", p.sessions],
                ["Minutes", p.minutes],
                ["Avg score", p.avgScore ?? "—"],
                ["Avg wpm", p.avgWpm ?? "—"],
                ["Fillers/100w", p.avgFillerRate ?? "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="font-display text-2xl font-extrabold">{v}</div>
                  <div className="o-muted text-xs">{k}</div>
                </div>
              ))}
            </div>
          </Card>
        ))}
        {chart("Overall score", "overall", "#22d3ee", [0, 100])}
        {chart("Speaking pace (words per minute)", "wpm", "#a78bfa")}
        {chart("Filler words per 100 words", "fillerRate", "#fbbf24")}
        <Card>
          <h3 className="mb-3 font-bold">Category balance (average)</h3>
          <div className="h-56">
            <ResponsiveContainer>
              <RadarChart data={radar}>
                <PolarGrid stroke="rgba(255,255,255,.12)" />
                <PolarAngleAxis dataKey="c" stroke="#8d95b5" fontSize={11} />
                <Radar
                  dataKey="v"
                  stroke="#8b5cf6"
                  fill="#8b5cf6"
                  fillOpacity={0.35}
                  animationDuration={1200}
                />
                <Tooltip {...tip} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <h3 className="mb-3 font-bold">Latest vs previous session</h3>
          {last.length < 2 ? (
            <p className="o-muted text-sm">Two scored sessions are needed to compare.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="o-muted text-left text-xs">
                <tr>
                  <th>Category</th>
                  <th>Previous</th>
                  <th>Latest</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {["overall", ...CATEGORIES].map((c) => {
                  const a = last[0]!.scores[c],
                    b = last[1]!.scores[c];
                  const d = a !== undefined && b !== undefined ? b - a : null;
                  return (
                    <tr key={c} className="border-t border-white/5">
                      <td className="py-1.5">{CATEGORY_LABEL[c]}</td>
                      <td>{a ?? "—"}</td>
                      <td>{b ?? "—"}</td>
                      <td
                        className={d === null ? "" : d >= 0 ? "text-emerald-300" : "text-rose-300"}
                      >
                        {d === null ? "—" : `${d >= 0 ? "+" : ""}${d}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Card>
        <Card>
          <h3 className="mb-3 font-bold">Recurring weaknesses</h3>
          {weak.isLoading ? (
            <Skeleton className="h-16" />
          ) : recurring.length === 0 ? (
            <p className="o-muted text-sm">No weaknesses recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {recurring.map(([k, n]) => (
                <li key={k} className="flex justify-between gap-3">
                  <span className="capitalize">{k}</span>
                  <span className="o-muted">×{n}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="o-muted mt-3 text-xs">
            Counts exact repeats of the AI's flagged issues; wording varies, so also see the report
            details.
          </p>
        </Card>
      </motion.div>
    </>
  );
}
