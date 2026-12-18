import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Mic, Pause, Play, RotateCcw, Square, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CameraPanel } from "../components/orato/CameraPanel";
import type { BodyReport } from "../lib/vision";
import { Waveform } from "../components/orato/Waveform";
import { Card, ErrorBox, PageHeader } from "../components/orato/ui";
import { ApiError, analyzeSpeech, getHealth, transcribeAudio } from "../lib/api";
import { useAuth } from "../lib/auth";
import { getFormat } from "../lib/formats";
import { supabase } from "../lib/supabase";
import { useRecorder } from "../lib/useRecorder";

export const Route = createFileRoute("/app/practice/$format")({
  component: Studio,
  validateSearch: (s: Record<string, unknown>) => ({
    topic: typeof s["topic"] === "string" ? (s["topic"] as string) : undefined,
  }),
  head: () => ({ meta: [{ title: "Practice Studio — ORATO" }] }),
});

const MAX_BYTES = 25 * 1024 * 1024;
const fmtTime = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const STEPS = ["Preparing", "Transcribing", "Analysing", "Saving report"];

function Studio() {
  const { format: fname } = Route.useParams();
  const search = Route.useSearch();
  const f = getFormat(fname);
  const nav = useNavigate();
  const qc = useQueryClient();
  const { user, profile } = useAuth();
  const health = useQuery({ queryKey: ["health"], queryFn: getHealth, staleTime: 60_000 });

  const own = f?.name === "Own Topic";
  const [topic, setTopic] = useState(search.topic ?? f?.topics[0] ?? "");
  const [custom, setCustom] = useState("");
  const finalTopic = own ? custom.trim() : topic;
  const [mode, setMode] = useState<"record" | "upload" | "type">("record");
  const [file, setFile] = useState<File | null>(null);
  const [typed, setTyped] = useState("");
  const [prepLeft, setPrepLeft] = useState<number | null>(null);
  const [step, setStep] = useState(-1);
  const [err, setErr] = useState<string | null>(null);
  const body = useRef<BodyReport | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const rec = useRecorder(f?.limit ?? 120, () => {
    toast.info("Time limit reached — recording stopped.");
    stopRef.current();
  });
  stopRef.current = rec.stop;
  const url = useMemo(() => (rec.blob ? URL.createObjectURL(rec.blob) : null), [rec.blob]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  useEffect(() => {
    if (prepLeft === null) return;
    if (prepLeft <= 0) {
      setPrepLeft(null);
      return;
    }
    const t = window.setTimeout(() => setPrepLeft(prepLeft - 1), 1000);
    return () => window.clearTimeout(t);
  }, [prepLeft]);

  if (!f) return <ErrorBox message={`Unknown practice format "${fname}".`} />;

  const busy = step >= 0;
  const typedWords = typed.trim().split(/\s+/).filter(Boolean).length;
  const ready =
    !!finalTopic &&
    (mode === "record" ? !!rec.blob : mode === "upload" ? !!file : typedWords >= 15);
  const stt = health.data?.sttConfigured;

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const x = e.target.files?.[0];
    if (!x) return;
    if (!/^audio\//.test(x.type)) {
      toast.error("Please choose an audio file (mp3, wav, m4a, webm, ogg).");
      return;
    }
    if (x.size > MAX_BYTES) {
      toast.error("That file is larger than 25 MB. Trim it and try again.");
      return;
    }
    setFile(x);
  };

  const submit = async () => {
    setErr(null);
    setStep(0);
    try {
      let transcript = "",
        durationSeconds = 0,
        source: "stt" | "browser" | "typed" = "typed",
        words: { word: string; start: number; end: number }[] | undefined;
      let recordingPath: string | undefined;
      const audio: Blob | null = mode === "record" ? rec.blob : mode === "upload" ? file : null;

      if (audio) {
        if (stt) {
          if (profile?.recording_consent && user) {
            // optional storage, only with consent
            const path = `${user.id}/${Date.now()}.${audio.type.includes("mp4") ? "m4a" : audio.type.includes("ogg") ? "ogg" : audio.type.includes("wav") ? "wav" : audio.type.includes("mpeg") ? "mp3" : "webm"}`;
            const up = await supabase.storage
              .from("recordings")
              .upload(path, audio, { contentType: audio.type });
            if (up.error) toast.warning("Could not store the recording; continuing with analysis.");
            else recordingPath = path;
          }
          setStep(1);
          const t = await transcribeAudio(
            audio,
            mode === "upload" && file
              ? file.name
              : `speech.${audio.type.includes("mp4") ? "m4a" : "webm"}`,
          ).catch((e) => {
            if (mode !== "record" || !rec.browserTranscript) throw e;
            toast.warning("Server transcription failed; using your browser's transcript.");
            return null;
          });
          transcript = t?.text ?? rec.browserTranscript;
          words = t?.words;
          durationSeconds = t?.durationSeconds || rec.elapsed;
          source = t ? "stt" : "browser";
        } else if (mode === "record" && rec.browserTranscript) {
          transcript = rec.browserTranscript;
          durationSeconds = rec.elapsed;
          source = "browser";
        } else {
          throw new Error(
            mode === "upload"
              ? "Audio upload needs a speech-to-text service, which isn't configured on this server. Type your transcript instead."
              : "No speech could be transcribed. Speech-to-text isn't configured and your browser didn't capture words — try typing your response.",
          );
        }
      } else {
        transcript = typed.trim();
        source = "typed";
      }

      if (transcript.trim().split(/\s+/).length < 5)
        throw new Error(
          "We couldn't hear enough speech to analyse. Check your microphone and try again.",
        );
      setStep(2);
      const timer = window.setTimeout(() => setStep(3), 12000);
      const res = await analyzeSpeech({
        format: f.name,
        topic: finalTopic,
        transcript,
        durationSeconds,
        source,
        words,
        recordingPath,
        body: mode === "record" ? (body.current ?? undefined) : undefined,
      }).finally(() => window.clearTimeout(timer));
      await qc.invalidateQueries({ queryKey: ["sessions"] });
      await nav({ to: "/app/report/$id", params: { id: res.sessionId } });
    } catch (e) {
      setStep(-1);
      setErr(e instanceof ApiError || e instanceof Error ? e.message : "Something went wrong.");
    }
  };

  const recording = rec.state === "recording",
    paused = rec.state === "paused";
  const nearLimit = f.limit - rec.elapsed <= 10 && recording;

  return (
    <>
      <PageHeader
        title={f.name}
        sub={f.desc}
        right={
          <Link to="/app/practice" className="o-btn o-btn-ghost">
            All formats
          </Link>
        }
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="space-y-4 lg:col-span-1">
          <div>
            <label className="o-label" htmlFor="topic">
              Topic
            </label>
            {own ? (
              <input
                id="topic"
                className="o-input"
                placeholder="Type your topic"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                maxLength={200}
              />
            ) : (
              <select
                id="topic"
                className="o-input"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={busy}
              >
                {[...new Set([topic, ...f.topics])].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            )}
          </div>
          <div>
            <div className="o-label">Instructions</div>
            <p className="text-sm">{f.how}</p>
          </div>
          <div>
            <div className="o-label">Focus areas</div>
            <div className="flex flex-wrap gap-1.5">
              {f.focus.map((x) => (
                <span key={x} className="rounded-full bg-white/5 px-2 py-0.5 text-xs">
                  {x}
                </span>
              ))}
            </div>
          </div>
          <div className="o-muted text-sm">
            Time limit <b className="text-white">{fmtTime(f.limit)}</b>
            {f.prep ? (
              <>
                {" "}
                · Prep <b className="text-white">{f.prep}s</b>
              </>
            ) : null}
          </div>
          {f.prep > 0 &&
            mode === "record" &&
            rec.state === "idle" &&
            (prepLeft === null ? (
              <button className="o-btn o-btn-ghost w-full" onClick={() => setPrepLeft(f.prep)}>
                Start prep timer ({f.prep}s)
              </button>
            ) : (
              <div className="rounded-xl bg-amber-400/10 p-3 text-center text-sm text-amber-200">
                Prep time: <b>{prepLeft}s</b>{" "}
                <button className="ml-2 underline" onClick={() => setPrepLeft(null)}>
                  skip
                </button>
              </div>
            ))}
        </Card>

        <Card className="lg:col-span-2">
          <div className="mb-4 flex gap-2" role="tablist">
            {(
              [
                ["record", "Record", Mic],
                ["upload", "Upload audio", Upload],
                ["type", "Type response", null],
              ] as const
            ).map(([k, l, I]) => (
              <button
                key={k}
                role="tab"
                aria-selected={mode === k}
                disabled={busy || recording || paused}
                onClick={() => setMode(k)}
                className={`o-btn !py-2 text-sm ${mode === k ? "o-btn-primary" : "o-btn-ghost"}`}
              >
                {I && <I size={14} />}
                {l}
              </button>
            ))}
          </div>

          {mode === "record" && (
            <div className="rounded-2xl bg-black/20 p-5 text-center">
              <Waveform analyser={rec.analyser} active={recording} />
              <motion.div
                animate={{ scale: nearLimit ? [1, 1.06, 1] : 1 }}
                transition={{ repeat: nearLimit ? Infinity : 0, duration: 1 }}
                className={`font-display my-3 text-5xl font-extrabold tabular-nums ${nearLimit ? "text-rose-300" : ""}`}
              >
                {fmtTime(rec.elapsed)}
                <span className="o-muted text-lg"> / {fmtTime(f.limit)}</span>
              </motion.div>
              {!rec.supported && (
                <p className="mb-3 text-sm text-amber-200">
                  Recording isn't supported in this browser. Use Upload audio or Type response.
                </p>
              )}
              {rec.error && (
                <p role="alert" className="mb-3 text-sm text-rose-300">
                  {rec.error}
                </p>
              )}
              <div className="flex flex-wrap justify-center gap-3">
                {rec.state === "idle" && (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    className="o-btn o-btn-primary"
                    onClick={() => {
                      setPrepLeft(null);
                      body.current = null;
                      void rec.start();
                    }}
                    disabled={busy || !rec.supported || !finalTopic}
                  >
                    <Mic size={16} />
                    Start recording
                  </motion.button>
                )}
                {recording && (
                  <>
                    <button className="o-btn o-btn-ghost" onClick={rec.pause}>
                      <Pause size={16} />
                      Pause
                    </button>
                    <button className="o-btn o-btn-danger" onClick={rec.stop}>
                      <Square size={16} />
                      Stop
                    </button>
                  </>
                )}
                {paused && (
                  <>
                    <button className="o-btn o-btn-primary" onClick={rec.resume}>
                      <Play size={16} />
                      Resume
                    </button>
                    <button className="o-btn o-btn-danger" onClick={rec.stop}>
                      <Square size={16} />
                      Stop
                    </button>
                  </>
                )}
                {rec.state === "stopped" && (
                  <button className="o-btn o-btn-ghost" onClick={rec.reset} disabled={busy}>
                    <RotateCcw size={16} />
                    Re-record
                  </button>
                )}
              </div>
              {recording && (
                <p className="mt-3 flex items-center justify-center gap-2 text-xs text-rose-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />
                  Recording
                </p>
              )}
              {(recording || paused || rec.state === "stopped") && (
                <div
                  className="mt-4 max-h-40 overflow-y-auto rounded-xl bg-white/5 p-3 text-left text-sm"
                  aria-live="polite"
                >
                  <div className="o-label">Live transcript (browser preview)</div>
                  {rec.browserTranscript ||
                    "No words captured yet. Live preview needs Chrome, Edge or Safari."}
                </div>
              )}
              <CameraPanel
                active={recording}
                session={rec.state === "idle" ? 0 : 1}
                onReport={(r) => (body.current = r)}
              />
              {url && <audio className="mx-auto mt-4 w-full max-w-md" controls src={url} />}
            </div>
          )}

          {mode === "upload" && (
            <div className="rounded-2xl border border-dashed border-white/20 p-8 text-center">
              <Upload className="mx-auto mb-2 o-muted" />
              <input
                type="file"
                accept="audio/*"
                onChange={onFile}
                disabled={busy}
                className="mx-auto block text-sm"
                aria-label="Upload an audio file"
              />
              <p className="o-muted mt-2 text-xs">mp3, wav, m4a, webm or ogg · up to 25 MB</p>
              {file && (
                <p className="mt-3 text-sm">
                  {file.name} · {(file.size / 1048576).toFixed(1)} MB
                </p>
              )}
              {health.data && !stt && (
                <p className="mt-3 text-sm text-amber-200">
                  Speech-to-text isn't configured on this server, so uploads can't be transcribed
                  yet.
                </p>
              )}
            </div>
          )}

          {mode === "type" && (
            <div>
              <textarea
                className="o-input min-h-48"
                placeholder="Type or paste what you would say (at least 15 words)…"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={busy}
                maxLength={24000}
              />
              <p className="o-muted mt-1 text-xs">
                {typedWords} words · typed responses can't measure pace or pauses — those will be
                shown as unavailable.
              </p>
            </div>
          )}

          {err && (
            <div className="mt-4">
              <ErrorBox message={err} />
            </div>
          )}
          <button
            className="o-btn o-btn-primary mt-5 w-full"
            disabled={!ready || busy || recording || paused}
            onClick={() => void submit()}
          >
            {busy ? "Working…" : "Analyse my speech"}
          </button>
          {mode === "record" && rec.state === "stopped" && health.data && !stt && (
            <p className="o-muted mt-2 text-xs">
              Speech-to-text isn't configured, so your browser's built-in recognition is used. Pace
              and pauses will be less precise.
            </p>
          )}
        </Card>
      </div>

      <AnimatePresence>
        {busy && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-[#05070f]/85 backdrop-blur-sm"
            role="status"
            aria-live="polite"
          >
            <motion.div
              initial={{ scale: 0.92, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              className="o-glass w-80 p-6"
            >
              <motion.div
                className="mx-auto mb-5 h-14 w-14 rounded-full border-4 border-violet-400/30 border-t-cyan-300"
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, ease: "linear", duration: 1 }}
              />
              <ul className="space-y-2 text-sm">
                {STEPS.map((s, i) =>
                  i === 1 && !stt && mode !== "upload" ? null : (
                    <li
                      key={s}
                      className={
                        i < step ? "text-emerald-300" : i === step ? "font-semibold" : "o-muted"
                      }
                    >
                      {i < step ? "✓" : i === step ? "●" : "○"} {s}
                    </li>
                  ),
                )}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
