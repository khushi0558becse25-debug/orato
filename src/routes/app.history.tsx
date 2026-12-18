import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useMemo, useState } from "react";
import {
  EmptyState,
  ErrorBox,
  PageHeader,
  Skeleton,
  fadeUp,
  stagger,
} from "../components/orato/ui";
import { FORMATS } from "../lib/formats";
import { scoreColor } from "../lib/stats";
import { useSessions } from "../lib/useSessions";

export const Route = createFileRoute("/app/history")({
  component: History,
  head: () => ({ meta: [{ title: "History — ORATO" }] }),
});

function History() {
  const q = useSessions();
  const [fmt, setFmt] = useState("All");
  const rows = useMemo(
    () => (q.data ?? []).filter((r) => fmt === "All" || r.format === fmt),
    [q.data, fmt],
  );
  return (
    <>
      <PageHeader
        title="Session history"
        sub="Every analysed session, saved privately to your account."
        right={
          <select
            className="o-input !w-auto"
            value={fmt}
            onChange={(e) => setFmt(e.target.value)}
            aria-label="Filter by format"
          >
            <option>All</option>
            {FORMATS.map((f) => (
              <option key={f.name}>{f.name}</option>
            ))}
          </select>
        }
      />
      {q.isLoading ? (
        <div className="grid gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : q.error ? (
        <ErrorBox message="Could not load history." onRetry={() => void q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No sessions yet"
          body={
            fmt === "All" ? "Your analysed sessions will appear here." : `No ${fmt} sessions yet.`
          }
          action={
            <Link to="/app/practice" className="o-btn o-btn-primary">
              Start practising
            </Link>
          }
        />
      ) : (
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-3">
          {rows.map((r) => (
            <motion.div key={r.id} variants={fadeUp} whileHover={{ x: 4 }}>
              <Link
                to="/app/report/$id"
                params={{ id: r.id }}
                className="o-glass flex items-center justify-between gap-4 p-4"
              >
                <div className="min-w-0">
                  <div className="font-semibold">
                    {r.format} <span className="o-muted font-normal">· {r.topic}</span>
                  </div>
                  <div className="o-muted text-xs">
                    {new Date(r.createdAt).toLocaleString()} ·{" "}
                    {Math.round((r.durationSeconds / 60) * 10) / 10} min
                    {r.wpm ? ` · ${r.wpm} wpm` : ""}
                    {r.fillerTotal !== null ? ` · ${r.fillerTotal} fillers` : ""}
                  </div>
                </div>
                <div
                  className="font-display text-2xl font-extrabold"
                  style={{ color: r.overall === null ? undefined : scoreColor(r.overall) }}
                >
                  {r.overall ?? "—"}
                </div>
              </Link>
            </motion.div>
          ))}
        </motion.div>
      )}
    </>
  );
}
