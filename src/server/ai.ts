import { aiConfig } from "./env";
import { HttpError } from "./auth";

export async function chatCompletion(opts: {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  json?: boolean;
  temperature?: number;
}): Promise<{ text: string; model: string }> {
  const cfg = aiConfig();
  if (!cfg)
    throw new HttpError(503, "AI provider is not configured. Set AI_API_KEY (see .env.example).");
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model: cfg.model,
      messages: opts.messages,
      temperature: opts.temperature ?? 0.3,
      ...(opts.json ? { response_format: { type: "json_object" } } : {}),
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    console.error(
      "AI provider error",
      res.status,
      (await res.text().catch(() => "")).slice(0, 300),
    );
    throw new HttpError(502, "The AI provider returned an error. Please try again.");
  }
  const data = await res.json();
  const text: string = data.choices?.[0]?.message?.content ?? "";
  if (!text) throw new HttpError(502, "The AI provider returned an empty response.");
  return { text, model: cfg.model };
}
