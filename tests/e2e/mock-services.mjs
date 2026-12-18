// Minimal stand-ins for Supabase (auth + REST), an OpenAI-compatible chat API and STT.
// Used only by tests/e2e/api.test.mjs. NOT a substitute for testing against real Supabase.
import http from "node:http";
export const store = {};
let mode = "ok";
const REPORT = {
  headline: "Clear but unfocused",
  summary: "You made a clear point but drifted.",
  vocabulary_language: {
    score: 70,
    explanation: "Good range.",
    evidence: ["we need better schools"],
  },
  content: { score: 62, explanation: "Relevant but thin.", evidence: [] },
  structure: { score: 55, explanation: "No conclusion.", evidence: [] },
  confidence_communication: {
    score: 66,
    explanation: "Some hedging.",
    evidence: ["I think maybe"],
  },
  strengths: ["Clear opening"],
  weaknesses: [
    {
      issue: "No conclusion",
      evidence: "so yeah",
      fix: "End with a takeaway",
      betterVersion: "In short, invest in teachers.",
    },
  ],
  exercises: ["Practise 30s closings"],
  improvedSpeech: "Better speech.",
  nextPracticePlan: "Do two short drills.",
};
export function start(port) {
  const srv = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString();
    const url = req.url ?? "";
    const send = (code, body, h = {}) => {
      res.writeHead(code, { "content-type": "application/json", ...h });
      res.end(typeof body === "string" ? body : JSON.stringify(body));
    };
    if (url === "/__mode") {
      mode = raw;
      return send(200, {});
    }
    if (url === "/__dump") return send(200, store);
    if (url.startsWith("/auth/v1/user")) {
      const t = (req.headers.authorization ?? "").replace("Bearer ", "");
      return t === "token-u1"
        ? send(200, {
            id: "u1",
            email: "a@b.c",
            aud: "authenticated",
            app_metadata: {},
            user_metadata: {},
            created_at: "",
          })
        : send(401, { message: "invalid" });
    }
    if (url.startsWith("/rest/v1/")) {
      const table = url.slice(9).split("?")[0];
      if (req.method === "POST") {
        const body = JSON.parse(raw || "[]");
        const rows = (Array.isArray(body) ? body : [body]).map((r) => ({
          id: `${table}-${(store[table]?.length ?? 0) + 1}`,
          created_at: new Date().toISOString(),
          ...r,
        }));
        (store[table] ??= []).push(...rows);
        if ((req.headers.prefer ?? "").includes("return=representation"))
          return send(201, String(req.headers.accept).includes("pgrst.object") ? rows[0] : rows);
        return send(201, "");
      }
      return send(200, "[]");
    }
    if (url.startsWith("/ai/chat/completions")) {
      const p = JSON.parse(raw);
      if (p.response_format)
        return send(200, {
          choices: [
            {
              message: { content: mode === "badjson" ? "not json at all" : JSON.stringify(REPORT) },
            },
          ],
        });
      return send(200, { choices: [{ message: { content: "Try a 3-point structure." } }] });
    }
    if (url.startsWith("/stt/audio/transcriptions"))
      return send(200, {
        text: "hello everyone um today we talk",
        duration: 9,
        words: [
          { word: "hello", start: 0, end: 0.5 },
          { word: "everyone", start: 0.6, end: 1.2 },
          { word: "um", start: 4, end: 4.3 },
          { word: "today", start: 4.4, end: 5 },
          { word: "we", start: 5.1, end: 5.3 },
          { word: "talk", start: 5.4, end: 9 },
        ],
      });
    send(404, {});
  });
  return new Promise((r) => srv.listen(port, "127.0.0.1", () => r(srv)));
}
