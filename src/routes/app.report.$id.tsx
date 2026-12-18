import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ChevronDown, Download } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from "recharts";
import { toast } from "sonner";
import {
  Bar,
  Card,
  ErrorBox,
  PageHeader,
  ScoreRing,
  Skeleton,
  stagger,
} from "../components/orato/ui";
import { fetchReport, type FullReport } from "../lib/data";
import { downloadReportPdf } from "../lib/pdf";
import { CATEGORIES, CATEGORY_LABEL, nextPractice, performanceLevel } from "../lib/stats";
import { HARD, SOFT_SINGLE } from "../lib/metrics";

export const Route = createFileRoute("/app/report/$id")({
  component: Report,
  head: () => ({ meta: [{ title: "Report — ORATO" }] }),
});

const BASIS = {
  measured: ["Measured", "bg-cyan-400/15 text-cyan-200"],
  transcript: ["Transcript-derived", "bg-violet-400/15 text-violet-200"],
  ai: ["AI assessment", "bg-amber-400/15 text-amber-200"],
} as const;
const Tag = ({ b }: { b: keyof typeof BASIS }) => (
  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${BASIS[b][1]}`}>
    {BASIS[b][0]}
  </span>
);

function Section({
  title,
  tag,
  score,
  children,
  open = false,
}: {
  title: string;
  tag?: keyof typeof BASIS;
  score?: number;
  children: ReactNode;
  open?: boolean;
}) {
  const [o, setO] = useState(open);
  return (
    <motion.div className="o-glass overflow-hidden" layout>
      <button
        className="flex w-full items-center justify-between gap-3 p-5 text-left"
        onClick={() => setO(!o)}
        aria-expanded={o}
      >
        <span className="flex items-center gap-3">
          <h3 className="text-lg font-bold">{title}</h3>
          {tag && <Tag b={tag} />}
        </span>
        <span className="flex items-center gap-3">
          {score !== undefined && <b className="font-display text-xl">{score}</b>}
          <motion.span animate={{ rotate: o ? 180 : 0 }}>
            <ChevronDown size={18} />
          </motion.span>
        </span>
      </button>
      {o && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          className="space-y-3 px-5 pb-5 text-sm"
        >
          {children}
        </motion.div>
      )}
    </motion.div>
  );
}

const Quote = ({ items }: { items?: string[] }) =>
  !items?.length ? null : (
    <ul className="space-y-1">
      {items.map((e, i) => (
        <li key={i} className="o-muted border-l-2 border-violet-400/50 pl-3 italic">
          “{e}”
        </li>
      ))}
    </ul>
  );
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function Transcript({ r }: { r: FullReport }) {
  const w = r.transcript.words;
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}']/gu, "");
  const cls = (word: string, prev?: string) => {
    const n = norm(word);
    if (HARD.includes(n)) return "bg-rose-400/25 rounded px-0.5";
    if (SOFT_SINGLE.includes(n)) return "bg-amber-400/20 rounded px-0.5";
    if (prev && n === prev && n.length > 1) return "bg-violet-400/25 rounded px-0.5";
    return "";
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3 text-xs">
        <span className="rounded bg-rose-400/25 px-1.5">filler (um, uh…)</span>
        <span className="rounded bg-amber-400/20 px-1.5">possible filler</span>
        <span className="rounded bg-violet-400/25 px-1.5">repeated word</span>
        {w?.length ? <span className="rounded bg-cyan-400/20 px-1.5">⏸ pause ≥ 0.7s</span> : null}
      </div>
      <p className="leading-8">
        {w?.length
          ? w.map((x, i) => {
              const p = w[i - 1];
              const gap = p ? x.start - p.end : 0;
              return (
                <Fragment key={i}>
                  {(i === 0 || i % 25 === 0) && (
                    <span className="o-muted mr-1 text-[10px]">[{mmss(x.start)}]</span>
                  )}
                  {gap >= 0.7 && (
                    <span className="mx-1 rounded bg-cyan-400/20 px-1 text-[10px]">
                      ⏸ {gap.toFixed(1)}s
                    </span>
                  )}
                  <span className={cls(x.word, p ? norm(p.word) : undefined)}>{x.word}</span>{" "}
                </Fragment>
              );
            })
          : r.transcript.text.split(/(\s+)/).map((t, i, a) =>
              /\s+/.test(t) ? (
                t
              ) : (
                <span key={i} className={cls(t, norm(a[i - 2] ?? ""))}>
                  {t}
                </span>
              ),
            )}
      </p>
      {!w?.length && (
        <p className="o-muted text-xs">
          Timestamps and pause markers are unavailable for this transcript (
          {r.transcript.source === "typed"
            ? "typed text"
            : "no word-level timing from the recognition engine"}
          ).
        </p>
      )}
    </div>
  );
}

function Report() {
  const { id } = Route.useParams();
  const q = useQuery({ queryKey: ["report", id], queryFn: () => fetchReport(id) });
  if (q.isLoading)
    return (
      <div className="space-y-4">
        <Skeleton className="h-48" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  if (q.error || !q.data)
    return (
      <>
        <ErrorBox
          message={(q.error as Error)?.message ?? "Report not found."}
          onRetry={() => void q.refetch()}
        />
        <Link to="/app/history" className="o-btn o-btn-ghost mt-4">
          Back to history
        </Link>
      </>
    );
  const r = q.data,
    rep = r.report,
    m = r.measured;
  const sc = (c: string) => r.scores.find((s) => s.category === c);
  const overall = sc("overall")?.score ?? 0;
  const radar = CATEGORIES.map((c) => ({ c: CATEGORY_LABEL[c], v: sc(c)?.score ?? 0 }));
  const low = CATEGORIES.map((c) => sc(c))
    .filter(Boolean)
    .sort((a, b) => a!.score - b!.score)
    .slice(0, 3);
  const nx = nextPractice(low[0]?.category);
  const prev = r.previous[0];

  return (
    <div className="space-y-4">
      <PageHeader
        title={`${r.session.format} report`}
        sub={`${r.session.topic} · ${new Date(r.session.created_at).toLocaleString()}`}
        right={
          <button
            className="o-btn o-btn-primary"
            onClick={() =>
              void downloadReportPdf(r).catch(() => toast.error("Could not generate the PDF."))
            }
          >
            <Download size={16} />
            Download PDF
          </button>
        }
      />
      {rep.demoNote && (
        <div
          role="note"
          className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-100"
        >
          {rep.demoNote}
        </div>
      )}
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        className="grid gap-4 lg:grid-cols-3"
      >
        <Card className="flex flex-col items-center justify-center text-center">
          <ScoreRing score={overall} size={150} label="overall" />
          <div className="mt-3 text-lg font-bold">{performanceLevel(overall)}</div>
          <div className="o-muted text-sm">{rep.headline}</div>
          {prev && (
            <div
              className={`mt-2 text-sm ${overall - prev.overall >= 0 ? "text-emerald-300" : "text-rose-300"}`}
            >
              {overall - prev.overall >= 0 ? "▲" : "▼"} {Math.abs(overall - prev.overall)} vs
              previous attempt ({prev.overall})
            </div>
          )}
        </Card>
        <Card className="lg:col-span-1">
          <div className="h-52">
            <ResponsiveContainer>
              <RadarChart
                data={radar}
                outerRadius="60%"
                margin={{ left: 36, right: 36, top: 8, bottom: 8 }}
              >
                <PolarGrid stroke="rgba(255,255,255,.12)" />
                <PolarAngleAxis dataKey="c" stroke="#8d95b5" fontSize={10} />
                <Radar
                  dataKey="v"
                  stroke="#22d3ee"
                  fill="#22d3ee"
                  fillOpacity={0.3}
                  animationDuration={1200}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="space-y-2">
          {CATEGORIES.map((c) => (
            <div key={c}>
              <div className="flex justify-between text-sm">
                <span>{CATEGORY_LABEL[c]}</span>
                <b>{sc(c)?.score ?? "—"}</b>
              </div>
              <Bar value={sc(c)?.score ?? 0} />
            </div>
          ))}
        </Card>
      </motion.div>

      <Section title="A. Overall performance" open>
        <p>{rep.summary}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1 font-semibold text-emerald-300">Main strengths</div>
            <ul className="list-disc space-y-1 pl-5">
              {rep.strengths?.slice(0, 3).map((s: string, i: number) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
          <div>
            <div className="mb-1 font-semibold text-rose-300">Main weaknesses</div>
            <ul className="list-disc space-y-1 pl-5">
              {rep.weaknesses?.slice(0, 3).map((w: any, i: number) => (
                <li key={i}>{w.issue}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="o-muted text-xs">Overall = {sc("overall")?.explanation}</p>
        {r.previous.length > 0 && (
          <p className="o-muted text-xs">
            Previous overall scores: {r.previous.map((p) => p.overall).join(", ")}
          </p>
        )}
      </Section>

      <Section title="B. Delivery analysis" tag="measured" score={sc("delivery")?.score} open>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Pace", m.wordsPerMinute === null ? "unavailable" : `${m.wordsPerMinute} wpm`],
            ["Duration", `${Math.round(m.durationSeconds)}s`],
            ["Words", m.wordCount],
            ["Fillers", `${m.fillers.total} (${m.fillers.ratePer100Words}/100w)`],
            ["Pauses", m.pauses ? m.pauses.count : "unavailable"],
            ["Long pauses", m.pauses ? m.pauses.longCount : "unavailable"],
            ["Repeated words", m.repetitions.count],
            ["Longest pause", m.pauses ? `${m.pauses.longest}s` : "unavailable"],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-xl bg-white/5 p-3">
              <div className="font-display text-lg font-bold">{String(v)}</div>
              <div className="o-muted text-xs">{k}</div>
            </div>
          ))}
        </div>
        {Object.keys({ ...m.fillers.hard, ...m.fillers.soft }).length > 0 && (
          <p>
            <b>Filler words:</b>{" "}
            {Object.entries({ ...m.fillers.hard, ...m.fillers.soft })
              .map(([k, v]) => `“${k}” ×${v}`)
              .join(", ")}
          </p>
        )}
        {m.repetitions.examples.length > 0 && (
          <p>
            <b>Repeated:</b> {m.repetitions.examples.join(", ")}
          </p>
        )}
        <p className="o-muted">
          <b>How this score was calculated:</b> {sc("delivery")?.explanation}
        </p>
        <ul className="o-muted list-disc space-y-1 pl-5 text-xs">
          {m.limitations.map((l: string, i: number) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
        <p className="o-muted text-xs">
          Vocal tone and pronunciation are not measured by ORATO.
        </p>
      </Section>

      {m.body && (
        <Section title="Body language (camera)" tag="measured" open>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(m.body.metrics as [string, string][]).map(([k, v]) => (
              <div key={k} className="rounded-xl bg-white/5 p-3">
                <div className="font-display text-lg font-bold">{v}</div>
                <div className="o-muted text-xs">{k}</div>
              </div>
            ))}
          </div>
          <b>Observations</b>
          <ul className="list-disc pl-5">
            {(m.body.observations as string[]).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <b>Suggestions</b>
          <ul className="list-disc pl-5">
            {(m.body.suggestions as string[]).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <p className="o-muted text-xs">
            Estimated from {m.body.secondsAnalysed}s of on-device video. These are heuristics and do
            not change your scores.
          </p>
        </Section>
      )}

      {(
        [
          ["content", "C. Content analysis", "Content"],
          ["structure", "D. Structure analysis", "Structure"],
          ["vocabulary_language", "E. Language analysis", "Language"],
          ["confidence_communication", "F. Communication and confidence", "Communication"],
        ] as const
      ).map(([k, t]) => (
        <Section
          key={k}
          title={t}
          tag={(sc(k)?.basis as keyof typeof BASIS) ?? "ai"}
          score={rep[k]?.score}
        >
          <p>{rep[k]?.explanation}</p>
          <Quote items={rep[k]?.evidence} />
          {k === "confidence_communication" && (
            <p className="o-muted text-xs">
              Judged from the words only. Voice, tone and body language are not assessed.
            </p>
          )}
        </Section>
      ))}

      <Section title="G. Detailed feedback" tag="ai">
        <div className="font-semibold text-emerald-300">Done well</div>
        <ul className="list-disc space-y-1 pl-5">
          {rep.strengths?.map((s: string, i: number) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
        <div className="font-semibold text-rose-300">Needs improvement</div>
        {rep.weaknesses?.map((w: any, i: number) => (
          <div key={i} className="space-y-1 rounded-xl bg-white/5 p-4">
            <div className="font-semibold">{w.issue}</div>
            <div className="o-muted italic">Evidence: “{w.evidence}”</div>
            <div>Fix: {w.fix}</div>
            <div className="text-emerald-300">Better: “{w.betterVersion}”</div>
          </div>
        ))}
        {rep.improvedSpeech && (
          <details className="rounded-xl bg-white/5 p-4">
            <summary className="cursor-pointer font-semibold">Suggested improved version</summary>
            <p className="mt-2 whitespace-pre-wrap">{rep.improvedSpeech}</p>
          </details>
        )}
      </Section>

      <Section title="H. Improvement plan" tag="ai" open>
        <div className="font-semibold">Three areas to focus on</div>
        <ol className="list-decimal space-y-1 pl-5">
          {low.map((s) => (
            <li key={s!.category}>
              {CATEGORY_LABEL[s!.category]} ({s!.score}/100)
            </li>
          ))}
        </ol>
        <div className="font-semibold">Exercises</div>
        <ul className="list-disc space-y-1 pl-5">
          {rep.exercises?.map((x: string, i: number) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
        <p>{rep.nextPracticePlan}</p>
        <Link
          to="/app/practice/$format"
          params={{ format: nx.format }}
          search={{ topic: nx.topic }}
          className="o-btn o-btn-primary"
        >
          Next: {nx.format} — {nx.topic}
        </Link>
      </Section>

      <Section title="I. Transcript" tag="transcript">
        <Transcript r={r} />
      </Section>
    </div>
  );
}
