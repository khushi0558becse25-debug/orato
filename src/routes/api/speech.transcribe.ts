import { createFileRoute } from "@tanstack/react-router";
import { errorResponse, HttpError, requireUser } from "../../server/auth";
import { sttConfig } from "../../server/env";
import { rateLimit } from "../../server/rateLimit";

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED = [
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/x-m4a",
  "audio/m4a",
];

export const Route = createFileRoute("/api/speech/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { user } = await requireUser(request);
          rateLimit(`transcribe:${user.id}`, 10, 10 * 60_000);
          const cfg = sttConfig();
          if (!cfg)
            throw new HttpError(
              503,
              "Speech-to-text is not configured. Set STT_API_KEY (see .env.example).",
            );

          const form = await request.formData();
          const file = form.get("audio");
          if (!(file instanceof File))
            throw new HttpError(400, "Attach an audio file in the 'audio' field.");
          const mime = file.type.split(";")[0] ?? "";
          if (!ALLOWED.includes(mime))
            throw new HttpError(415, `Unsupported audio type "${mime}".`);
          if (file.size === 0) throw new HttpError(400, "The audio file is empty.");
          if (file.size > MAX_BYTES) throw new HttpError(413, "Audio must be 25 MB or smaller.");

          const body = new FormData();
          body.append("file", file, file.name || "speech.webm");
          body.append("model", cfg.model);
          body.append("response_format", "verbose_json");
          body.append("timestamp_granularities[]", "word");
          const res = await fetch(`${cfg.baseUrl}/audio/transcriptions`, {
            method: "POST",
            headers: { Authorization: `Bearer ${cfg.apiKey}` },
            body,
            signal: AbortSignal.timeout(120_000),
          });
          if (!res.ok) {
            console.error(
              "STT error",
              res.status,
              (await res.text().catch(() => "")).slice(0, 300),
            );
            throw new HttpError(502, "Transcription failed. Please try again.");
          }
          const data = await res.json();
          return Response.json({
            text: String(data.text ?? ""),
            durationSeconds: Number(data.duration ?? 0),
            words: Array.isArray(data.words)
              ? data.words.map((w: any) => ({
                  word: String(w.word),
                  start: Number(w.start),
                  end: Number(w.end),
                }))
              : [],
          });
        } catch (e) {
          return errorResponse(e);
        }
      },
    },
  },
});
