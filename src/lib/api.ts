import { supabase } from "./supabase";
import { analyzeLocally, demoCoachHistory, demoCoachSend, isDemo, saveDemoReport } from "./demo";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token;
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const t = await token();
  if (!t) throw new ApiError(401, "Please sign in again.");
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { ...(init.headers ?? {}), Authorization: `Bearer ${t}` },
    });
  } catch {
    throw new ApiError(0, "Network error. Check your connection and try again.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new ApiError(
      res.status,
      (body as { error?: string }).error ?? `Request failed (${res.status}).`,
    );
  return body as T;
}

export interface TimedWord {
  word: string;
  start: number;
  end: number;
}
export const transcribeAudio = (blob: Blob, filename: string) => {
  if (isDemo())
    return Promise.reject(
      new ApiError(
        503,
        "Audio transcription is not available in demo mode. Use the microphone (browser recognition) or type your response.",
      ),
    );
  const fd = new FormData();
  fd.append("audio", new File([blob], filename, { type: blob.type || "audio/webm" }));
  return call<{ text: string; durationSeconds: number; words: TimedWord[] }>(
    "/api/speech/transcribe",
    { method: "POST", body: fd },
  );
};
export const analyzeSpeech = (payload: {
  format: string;
  topic: string;
  transcript: string;
  durationSeconds: number;
  source: "stt" | "browser" | "typed";
  words?: TimedWord[];
  recordingPath?: string;
  body?: import("./vision").BodyReport;
}) =>
  isDemo()
    ? Promise.resolve({ sessionId: saveDemoReport(analyzeLocally(payload)) })
    : call<{ sessionId: string }>("/api/speech/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
export const coachHistory = () =>
  isDemo()
    ? Promise.resolve({ messages: demoCoachHistory() })
    : call<{ messages: { role: "user" | "assistant"; content: string }[] }>("/api/coach-chat", {
        method: "GET",
      });
export const coachSend = (message: string) =>
  isDemo()
    ? Promise.resolve({ answer: demoCoachSend(message) })
    : call<{ answer: string }>("/api/coach-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
export const getHealth = () =>
  isDemo()
    ? Promise.resolve({ supabaseConfigured: false, aiConfigured: false, sttConfigured: false })
    : fetch("/api/health").then(
        (r) =>
          r.json() as Promise<{
            supabaseConfigured: boolean;
            aiConfigured: boolean;
            sttConfigured: boolean;
          }>,
      );
