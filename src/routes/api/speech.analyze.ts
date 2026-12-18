import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { errorResponse, HttpError, requireUser } from "../../server/auth";
import { chatCompletion } from "../../server/ai";
import {
  computeMetrics,
  deliveryScore,
  overallScore,
  type MeasuredMetrics,
} from "../../lib/metrics";
import { rateLimit } from "../../server/rateLimit";

const Input = z.object({
  format: z.string().min(1).max(60),
  topic: z.string().min(1).max(300),
  transcript: z.string().min(10, "Transcript is too short to analyse.").max(24000),
  durationSeconds: z.number().min(0).max(3600),
  source: z.enum(["stt", "browser", "typed"]),
  words: z
    .array(z.object({ word: z.string().max(80), start: z.number(), end: z.number() }))
    .max(8000)
    .optional(),
  recordingPath: z.string().max(300).optional(),
  body: z
    .object({
      secondsAnalysed: z.number().min(0).max(3600),
      metrics: z.array(z.tuple([z.string().max(60), z.string().max(60)])).max(10),
      observations: z.array(z.string().max(300)).max(10),
      suggestions: z.array(z.string().max(300)).max(10),
    })
    .optional(),
});

const Cat = z.object({
  score: z.number().int().min(0).max(100),
  explanation: z.string(),
  evidence: z.array(z.string()).max(4),
});
const Report = z.object({
  headline: z.string(),
  summary: z.string(),
  vocabulary_language: Cat,
  content: Cat,
  structure: Cat,
  confidence_communication: Cat,
  strengths: z.array(z.string()).max(6),
  weaknesses: z
    .array(
      z.object({
        issue: z.string(),
        evidence: z.string(),
        fix: z.string(),
        betterVersion: z.string(),
      }),
    )
    .max(8),
  exercises: z.array(z.string()).max(5),
  improvedSpeech: z.string(),
  nextPracticePlan: z.string(),
});

const SYSTEM = `You are ORATO's speech coach. You evaluate a TRANSCRIPT of a spoken performance.
Rules:
- Evidence only from the transcript: quote exact short phrases in "evidence" fields. Never invent quotes.
- You cannot hear audio. Do not comment on emotion, tone, pitch, accent, pronunciation, eye contact or body language.
- Delivery metrics (pace, pauses, fillers) are measured separately by the server; do not score them and do not restate invented numbers.
- "confidence_communication" must be judged only from language: assertiveness of wording, hedging ("I think maybe", "sort of"), consistency, and audience-engagement devices in the text. Say so in its explanation.
- Scores 0-100, calibrated: short, vague or off-topic speech scores low; do not inflate.
- Tailor criteria to the practice format and topic.
- Each category "explanation" must address these aspects in turn, naming any that cannot be judged from the text:
  content = relevance to topic, depth of ideas, quality of arguments, examples/evidence, clarity of explanation;
  structure = introduction, logical flow, transitions, organisation of points, conclusion;
  vocabulary_language = vocabulary range, sentence clarity, grammar, repetitive expressions, overall effectiveness;
  confidence_communication = clarity of expression, directness, persuasiveness, confidence conveyed by wording.
- Respond with ONE JSON object only, matching exactly these keys: headline, summary, vocabulary_language{score,explanation,evidence[]}, content{...}, structure{...}, confidence_communication{...}, strengths[], weaknesses[{issue,evidence,fix,betterVersion}], exercises[], improvedSpeech, nextPracticePlan. Plain text, no markdown.`;

export const Route = createFileRoute("/api/speech/analyze")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { user, db } = await requireUser(request);
          rateLimit(`analyze:${user.id}`, 15, 10 * 60_000);
          const parsed = Input.safeParse(await request.json().catch(() => null));
          if (!parsed.success)
            throw new HttpError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
          const inp = parsed.data;
          if (inp.recordingPath && !inp.recordingPath.startsWith(`${user.id}/`))
            throw new HttpError(403, "Invalid recording path.");

          const measured: MeasuredMetrics = computeMetrics(
            inp.transcript,
            inp.durationSeconds,
            inp.source === "stt" ? inp.words : null,
          );
          const delivery = deliveryScore(measured);
          // Camera results live inside the `measured` JSON, so no migration is needed.
          const stored = { ...measured, body: inp.body };

          const { text, model } = await chatCompletion({
            json: true,
            messages: [
              { role: "system", content: SYSTEM },
              {
                role: "user",
                content: `Format: ${inp.format}\nTopic: ${inp.topic}\nDuration: ${inp.durationSeconds}s\n\nTranscript:\n"""\n${inp.transcript}\n"""`,
              },
            ],
          });
          let json: unknown;
          try {
            json = JSON.parse(text.replace(/^```json\s*|```\s*$/g, "").trim());
          } catch {
            throw new HttpError(502, "The AI returned an unreadable response. Please try again.");
          }
          const rp = Report.safeParse(json);
          if (!rp.success)
            throw new HttpError(502, "The AI returned an unexpected format. Please try again.");
          const r = rp.data;

          const overall = overallScore({
            delivery: delivery.score,
            vocabulary_language: r.vocabulary_language.score,
            content: r.content.score,
            structure: r.structure.score,
            confidence_communication: r.confidence_communication.score,
          });

          // Persist (RLS enforces ownership)
          const { data: session, error: sErr } = await db
            .from("practice_sessions")
            .insert({
              user_id: user.id,
              format: inp.format,
              topic: inp.topic,
              duration_seconds: Math.round(inp.durationSeconds),
            })
            .select("id, created_at")
            .single();
          if (sErr || !session) throw new HttpError(500, "Could not save the session.");
          const sid = session.id;

          const rows = [
            {
              category: "overall",
              score: overall,
              basis: "ai" as const,
              explanation:
                "Weighted average: delivery 25%, content 25%, structure 20%, vocabulary & language 15%, confidence & communication 15%.",
            },
            {
              category: "delivery",
              score: delivery.score,
              basis: "measured" as const,
              explanation: delivery.explanation,
            },
            {
              category: "vocabulary_language",
              score: r.vocabulary_language.score,
              basis: "ai" as const,
              explanation: r.vocabulary_language.explanation,
            },
            {
              category: "content",
              score: r.content.score,
              basis: "ai" as const,
              explanation: r.content.explanation,
            },
            {
              category: "structure",
              score: r.structure.score,
              basis: "ai" as const,
              explanation: r.structure.explanation,
            },
            {
              category: "confidence_communication",
              score: r.confidence_communication.score,
              basis: "ai" as const,
              explanation: r.confidence_communication.explanation,
            },
          ].map((x) => ({ ...x, session_id: sid, user_id: user.id }));

          const feedback = [
            ...r.strengths.map((s) => ({ kind: "strength", issue: s })),
            ...r.weaknesses.map((w) => ({
              kind: "weakness",
              issue: w.issue,
              evidence: w.evidence,
              fix: w.fix,
              example: w.betterVersion,
            })),
            ...r.exercises.map((x) => ({ kind: "exercise", issue: x })),
          ].map((x) => ({ ...x, session_id: sid, user_id: user.id }));

          const writes = await Promise.all([
            db.from("transcripts").insert({
              session_id: sid,
              user_id: user.id,
              text: inp.transcript,
              words: inp.words ?? null,
              source: inp.source,
            }),
            db
              .from("speech_analyses")
              .insert({ session_id: sid, user_id: user.id, measured: stored, ai_report: r, model }),
            db.from("performance_scores").insert(rows),
            feedback.length
              ? db.from("detailed_feedback").insert(feedback)
              : Promise.resolve({ error: null }),
            inp.recordingPath
              ? db.from("recordings").insert({
                  session_id: sid,
                  user_id: user.id,
                  storage_path: inp.recordingPath,
                  mime_type: "audio/webm",
                  size_bytes: 0,
                })
              : Promise.resolve({ error: null }),
          ]);
          if (writes.some((w) => w.error)) {
            console.error(writes.map((w) => w.error));
            throw new HttpError(500, "Analysis ran but saving the report failed.");
          }

          const { data: prev } = await db
            .from("performance_scores")
            .select("score, created_at")
            .eq("user_id", user.id)
            .eq("category", "overall")
            .neq("session_id", sid)
            .order("created_at", { ascending: false })
            .limit(5);

          return Response.json({
            sessionId: sid,
            createdAt: session.created_at,
            overall,
            scores: rows.map(({ category, score, basis, explanation }) => ({
              category,
              score,
              basis,
              explanation,
            })),
            measured: stored,
            report: r,
            labels: {
              measured: "Directly measured from timestamps/transcript",
              transcript: "Derived from the transcript text",
              ai: "AI qualitative assessment",
            },
            previousOverall: prev ?? [],
          });
        } catch (e) {
          return errorResponse(e);
        }
      },
    },
  },
});
