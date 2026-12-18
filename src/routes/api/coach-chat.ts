import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { errorResponse, HttpError, requireUser } from "../../server/auth";
import { chatCompletion } from "../../server/ai";
import { rateLimit } from "../../server/rateLimit";

const Input = z.object({ message: z.string().trim().min(1).max(4000) });

export const Route = createFileRoute("/api/coach-chat")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const { user, db } = await requireUser(request);
          const { data } = await db
            .from("coach_conversations")
            .select("role, content, created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: true })
            .limit(100);
          return Response.json({ messages: data ?? [] });
        } catch (e) {
          return errorResponse(e);
        }
      },
      POST: async ({ request }) => {
        try {
          const { user, db } = await requireUser(request);
          rateLimit(`coach:${user.id}`, 30, 10 * 60_000);
          const p = Input.safeParse(await request.json().catch(() => null));
          if (!p.success) throw new HttpError(400, "Message is required (max 4000 characters).");

          const [{ data: hist }, { data: sessions }, { data: weak }, { data: lastA }] =
            await Promise.all([
              db
                .from("coach_conversations")
                .select("role, content")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false })
                .limit(20),
              db
                .from("performance_scores")
                .select("category, score, created_at, practice_sessions(format, topic)")
                .eq("user_id", user.id)
                .eq("category", "overall")
                .order("created_at", { ascending: false })
                .limit(5),
              db
                .from("detailed_feedback")
                .select("issue")
                .eq("user_id", user.id)
                .eq("kind", "weakness")
                .order("created_at", { ascending: false })
                .limit(15),
              db
                .from("speech_analyses")
                .select("ai_report, measured")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false })
                .limit(1),
            ]);
          const la: any = lastA?.[0];
          const lastLine = la
            ? `\nMost recent report: "${la.ai_report?.headline ?? ""}" — ${String(la.ai_report?.summary ?? "").slice(0, 500)} Measured: ${la.measured?.wordsPerMinute ?? "pace n/a"} wpm, ${la.measured?.fillers?.total ?? "?"} fillers, ${la.measured?.pauses?.longCount ?? "n/a"} long pauses.`
            : "";

          const context = sessions?.length
            ? `Recent overall scores (newest first): ${sessions.map((s: any) => `${s.score} (${s.practice_sessions?.format ?? "?"}: ${s.practice_sessions?.topic ?? "?"})`).join("; ")}.\nRecent weaknesses flagged in analyses: ${(weak ?? []).map((w) => w.issue).join(" | ") || "none"}.${lastLine}`
            : "The user has no saved practice sessions yet.";

          const { text } = await chatCompletion({
            temperature: 0.6,
            messages: [
              {
                role: "system",
                content: `You are ORATO, a communication coach for speeches, interviews, debates and group discussions. Be specific, practical and concise. Use the practice history below when relevant and point out recurring weaknesses. Never claim to have heard or seen a performance beyond this data.\n\n${context}`,
              },
              ...(hist ?? [])
                .reverse()
                .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
              { role: "user", content: p.data.message },
            ],
          });

          const { error } = await db.from("coach_conversations").insert([
            { user_id: user.id, role: "user", content: p.data.message },
            { user_id: user.id, role: "assistant", content: text },
          ]);
          if (error) console.error("coach save failed", error);
          return Response.json({ answer: text });
        } catch (e) {
          return errorResponse(e);
        }
      },
    },
  },
});
