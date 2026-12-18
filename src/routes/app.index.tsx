import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useEffect, useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Award, Clock, Flame, Mic, Target, Trophy } from "lucide-react";
import {
  AnimatedNumber,
  Bar,
  Card,
  EmptyState,
  ErrorBox,
  PageHeader,
  ScoreRing,
  Skeleton,
  stagger,
} from "../components/orato/ui";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { ACHIEVEMENTS, CATEGORY_LABEL, dashboardStats, unlockedAchievements } from "../lib/stats";
import { useSessions } from "../lib/useSessions";

export const Route = createFileRoute("/app/")({
  component: Dashboard,
  head: () => ({ meta: [{ title: "Dashboard — ORATO" }] }),
});

function Dashboard() {
  const { user, profile, demo } = useAuth();
  const q = useSessions();
  const sessions = q.data ?? [];
  const s = useMemo(() => dashboardStats(sessions), [sessions]);
  const unlocked = useMemo(() => unlockedAchievements(sessions), [sessions]);

  useEffect(() => {
    // persist newly earned achievements
    if (!user || demo || !unlocked.length) return;
    void supabase.from("achievements").upsert(
      unlocked.map((code) => ({ user_id: user.id, code })),
      { onConflict: "user_id,code", ignoreDuplicates: true },
    );
  }, [user, demo, unlocked]);

  const name = profile?.display_name ?? "there";
  const goalSec = (profile?.daily_goal_minutes ?? 5) * 60;
  const goalPct = Math.min(100, Math.round((s.todaySeconds / goalSec) * 100));
  const delta =
    s.avgThisWeek !== null && s.avgLastWeek !== null ? s.avgThisWeek - s.avgLastWeek : null;

  if (q.isLoading)
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32" />
        ))}
        <Skeleton className="h-72 sm:col-span-2 lg:col-span-4" />
      </div>
    );
  if (q.error)
    return <ErrorBox message="Could not load your sessions." onRetry={() => void q.refetch()} />;

  return (
    <>
      <PageHeader
        title={`Welcome, ${name}`}
        sub="Here is how your speaking is going."
        right={
          <Link to="/app/practice" className="o-btn o-btn-primary">
            <Mic size={16} />
            New practice
          </Link>
        }
      />
      {s.total === 0 ? (
        <EmptyState
          title="Your first session is waiting"
          body="Record a short speech and ORATO will measure your pace, pauses and fillers and give you evidence-based feedback. Your dashboard fills up as you practise."
          action={
            <Link to="/app/practice" className="o-btn o-btn-primary">
              Start your first session
            </Link>
          }
        />
      ) : (
        <motion.div
          variants={stagger}
          initial="hidden"
          animate="show"
          className="grid gap-4 lg:grid-cols-4"
        >
          <Card className="flex items-center gap-5 lg:col-span-2">
            <ScoreRing score={s.latest} size={130} label="latest" />
            <div>
              <div className="o-muted text-sm">Overall speaking score</div>
              <div className="mt-1 text-sm">
                Average <b>{s.average ?? "—"}</b> across {s.total} session{s.total === 1 ? "" : "s"}
              </div>
              {delta !== null && (
                <div
                  className={`mt-1 text-sm ${delta >= 0 ? "text-emerald-300" : "text-rose-300"}`}
                >
                  {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)} vs last week
                </div>
              )}
            </div>
          </Card>
          <Card hover>
            <Target className="text-violet-300" size={20} />
            <div className="mt-3 font-display text-3xl font-extrabold">
              <AnimatedNumber value={s.total} />
            </div>
            <div className="o-muted text-sm">
              Practice sessions · {s.thisWeek} this week · {s.thisMonth} this month
            </div>
          </Card>
          <Card hover>
            <Clock className="text-cyan-300" size={20} />
            <div className="mt-3 font-display text-3xl font-extrabold">
              <AnimatedNumber value={s.totalMinutes} /> min
            </div>
            <div className="o-muted text-sm">Total speaking time</div>
          </Card>
          <Card hover>
            <Flame className="text-amber-300" size={20} />
            <div className="mt-3 font-display text-3xl font-extrabold">
              <AnimatedNumber value={s.streak} /> day{s.streak === 1 ? "" : "s"}
            </div>
            <div className="o-muted text-sm">Practice streak</div>
          </Card>
          <Card className="lg:col-span-3">
            <h3 className="mb-3 font-bold">Score trend</h3>
            {s.trend.length < 2 ? (
              <p className="o-muted text-sm">Complete one more session to see your trend line.</p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer>
                  <AreaChart
                    data={s.trend.map((t) => ({
                      d: new Date(t.date).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      }),
                      overall: t.overall,
                    }))}
                  >
                    <defs>
                      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                    <XAxis dataKey="d" stroke="#8d95b5" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#8d95b5" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        background: "#10162a",
                        border: "1px solid rgba(255,255,255,.1)",
                        borderRadius: 12,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="overall"
                      stroke="#22d3ee"
                      strokeWidth={2.5}
                      fill="url(#g)"
                      animationDuration={1200}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
          <Card>
            <h3 className="mb-3 font-bold">Daily goal</h3>
            <Bar value={goalPct} color="linear-gradient(90deg,#8b5cf6,#22d3ee)" />
            <p className="o-muted mt-2 text-sm">
              {Math.round(s.todaySeconds / 60)} of {profile?.daily_goal_minutes ?? 5} min today
              {goalPct >= 100 ? " — goal reached 🎉" : ""}
            </p>
            <Link to="/app/profile" className="o-muted mt-2 block text-xs underline">
              Change goal
            </Link>
          </Card>
          <Card className="lg:col-span-3">
            <h3 className="mb-3 font-bold">Strengths and weaknesses</h3>
            {Object.keys(s.categoryAverages).length === 0 ? (
              <p className="o-muted text-sm">Category scores appear after your first analysis.</p>
            ) : (
              Object.entries(s.categoryAverages).map(([k, v]) => (
                <div key={k} className="mb-3">
                  <div className="mb-1 flex justify-between text-sm">
                    <span>
                      {CATEGORY_LABEL[k]}
                      {s.strongest?.[0] === k
                        ? " · strongest"
                        : s.weakest?.[0] === k
                          ? " · focus area"
                          : ""}
                    </span>
                    <b>{v}</b>
                  </div>
                  <Bar value={v} />
                </div>
              ))
            )}
          </Card>
          <Card className="lg:col-span-2">
            <h3 className="mb-1 font-bold">Recommended next practice</h3>
            <p className="o-muted text-sm">{s.recommendation.reason}</p>
            <div className="mt-4 rounded-xl bg-white/5 p-4">
              <div className="font-semibold">{s.recommendation.format}</div>
              <div className="o-muted text-sm">{s.recommendation.topic}</div>
            </div>
            <Link
              to="/app/practice/$format"
              params={{ format: s.recommendation.format }}
              search={{ topic: s.recommendation.topic }}
              className="o-btn o-btn-primary mt-4"
            >
              Practise this
            </Link>
          </Card>
          <Card className="lg:col-span-2">
            <h3 className="mb-3 font-bold">Recent sessions</h3>
            {sessions.slice(0, 5).map((r) => (
              <Link
                key={r.id}
                to="/app/report/$id"
                params={{ id: r.id }}
                className="flex items-center justify-between rounded-xl px-2 py-2.5 text-sm transition-colors hover:bg-white/5"
              >
                <span className="min-w-0">
                  <b>{r.format}</b> <span className="o-muted truncate">· {r.topic}</span>
                </span>
                <span className="font-display font-bold">{r.overall ?? "—"}</span>
              </Link>
            ))}
            <Link to="/app/history" className="o-muted mt-2 block text-xs underline">
              View all history
            </Link>
          </Card>
          <Card className="lg:col-span-4">
            <h3 className="mb-3 flex items-center gap-2 font-bold">
              <Trophy size={16} className="text-amber-300" />
              Achievements{" "}
              <span className="o-muted text-xs">
                {unlocked.length}/{ACHIEVEMENTS.length}
              </span>
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {ACHIEVEMENTS.map((a) => {
                const on = unlocked.includes(a.code);
                return (
                  <div
                    key={a.code}
                    className={`flex items-start gap-2 rounded-xl p-2.5 text-sm ${on ? "bg-emerald-400/10" : "bg-white/5 opacity-50"}`}
                  >
                    <Award size={16} className={on ? "text-emerald-300" : ""} />
                    <div>
                      <div className="font-semibold">{a.title}</div>
                      <div className="o-muted text-xs">{a.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </motion.div>
      )}
    </>
  );
}
