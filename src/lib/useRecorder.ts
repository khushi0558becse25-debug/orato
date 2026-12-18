import { useCallback, useEffect, useRef, useState } from "react";

export type RecState = "idle" | "recording" | "paused" | "stopped";
const pickMime = () =>
  ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find(
    (m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m),
  );

export function useRecorder(limitSeconds: number, onLimit?: () => void) {
  const [state, setState] = useState<RecState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [browserTranscript, setBrowserTranscript] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const sr = useRef<any>(null);
  const acc = useRef(0);
  const since = useRef(0);
  const tick = useRef<number | null>(null);
  const finalText = useRef("");
  const limitFired = useRef(false);

  const supported =
    typeof window !== "undefined" &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== "undefined" &&
    !!pickMime();

  const startSR = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    try {
      const r = new SR();
      r.continuous = true;
      r.interimResults = true;
      r.lang = "en-US";
      r.onresult = (e: any) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (e.results[i].isFinal) finalText.current += e.results[i][0].transcript + " ";
          else interim += e.results[i][0].transcript;
        setBrowserTranscript((finalText.current + interim).trim());
      };
      r.onend = () => {
        if (sr.current === r && rec.current?.state === "recording")
          try {
            r.start();
          } catch {
            /* already started */
          }
      };
      r.onerror = () => {};
      sr.current = r;
      r.start();
    } catch {
      sr.current = null;
    }
  };
  const stopSR = () => {
    const r = sr.current;
    sr.current = null;
    try {
      r?.stop();
    } catch {
      /* noop */
    }
  };

  const cleanup = () => {
    if (tick.current) window.clearInterval(tick.current);
    tick.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void ctx.current?.close().catch(() => {});
    ctx.current = null;
    setAnalyser(null);
  };
  useEffect(() => cleanup, []);

  const now = () => acc.current + (since.current ? (Date.now() - since.current) / 1000 : 0);

  const stop = useCallback(() => {
    if (!rec.current || rec.current.state === "inactive") return;
    acc.current = now();
    since.current = 0;
    setElapsed(acc.current);
    stopSR();
    rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setBlob(null);
    setBrowserTranscript("");
    finalText.current = "";
    acc.current = 0;
    setElapsed(0);
    limitFired.current = false;
    if (!supported)
      return setError(
        "Recording is not supported in this browser. Upload an audio file or type your response instead.",
      );
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      stream.current = s;
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      const ac = new AC();
      ctx.current = ac;
      const an = ac.createAnalyser();
      an.fftSize = 128;
      ac.createMediaStreamSource(s).connect(an);
      setAnalyser(an);
      const mime = pickMime()!;
      const mr = new MediaRecorder(s, { mimeType: mime });
      rec.current = mr;
      chunks.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      mr.onstop = () => {
        setBlob(new Blob(chunks.current, { type: mime.split(";")[0] }));
        setState("stopped");
        cleanup();
      };
      mr.start(1000);
      since.current = Date.now();
      setState("recording");
      startSR();
      tick.current = window.setInterval(() => {
        const t = now();
        setElapsed(t);
        if (t >= limitSeconds && !limitFired.current) {
          limitFired.current = true;
          onLimit?.();
        }
      }, 200);
    } catch (e) {
      cleanup();
      const name = (e as DOMException).name;
      setError(
        name === "NotAllowedError"
          ? "Microphone access was denied. Allow it in your browser's site settings and try again, or upload a file."
          : name === "NotFoundError"
            ? "No microphone was found on this device."
            : "Could not start recording. Try another browser or upload a file.",
      );
      setState("idle");
    }
  }, [limitSeconds, onLimit, supported]);

  const pause = useCallback(() => {
    if (rec.current?.state === "recording") {
      acc.current = now();
      since.current = 0;
      rec.current.pause();
      stopSR();
      setState("paused");
    }
  }, []);
  const resume = useCallback(() => {
    if (rec.current?.state === "paused") {
      since.current = Date.now();
      rec.current.resume();
      startSR();
      setState("recording");
    }
  }, []);
  const reset = useCallback(() => {
    setBlob(null);
    setElapsed(0);
    acc.current = 0;
    setState("idle");
    setBrowserTranscript("");
    finalText.current = "";
    setError(null);
  }, []);

  return {
    state,
    elapsed,
    blob,
    error,
    analyser,
    browserTranscript,
    supported,
    start,
    pause,
    resume,
    stop,
    reset,
    mime: blob?.type ?? "audio/webm",
  };
}
