// Run: node tests/e2e/api.e2e.mjs   (spawns mock services + the dev server)
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { start } from "./mock-services.mjs";

const MOCK = 5300,
  APP = 5301,
  B = `http://127.0.0.1:${APP}`,
  M = `http://127.0.0.1:${MOCK}`;
const mock = await start(MOCK);
const app = spawn("npx", ["vite", "dev", "--host", "127.0.0.1", "--port", String(APP)], {
  env: {
    ...process.env,
    VITE_SUPABASE_URL: M,
    VITE_SUPABASE_ANON_KEY: "anon",
    AI_API_KEY: "k",
    AI_BASE_URL: `${M}/ai`,
    STT_API_KEY: "k",
    STT_BASE_URL: `${M}/stt`,
  },
  stdio: "ignore",
  detached: true,
});
const stop = () => {
  try {
    process.kill(-app.pid);
  } catch {
    app.kill();
  }
  mock.close();
};
let passed = 0;
const ok = (n) => {
  passed++;
  console.log("  ✓", n);
};
try {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(`${B}/api/health`);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  const H = { Authorization: "Bearer token-u1", "Content-Type": "application/json" };
  const post = (p, body, h = H) =>
    fetch(B + p, { method: "POST", headers: h, body: JSON.stringify(body) });
  const dump = () => fetch(M + "/__dump").then((r) => r.json());
  const good = {
    format: "Speech",
    topic: "Education",
    transcript: "hello everyone um today we talk",
    durationSeconds: 9,
    source: "stt",
    words: [
      { word: "hello", start: 0, end: 0.5 },
      { word: "everyone", start: 0.6, end: 1.2 },
      { word: "um", start: 4, end: 4.3 },
      { word: "today", start: 4.4, end: 5 },
      { word: "we", start: 5.1, end: 5.3 },
      { word: "talk", start: 5.4, end: 9 },
    ],
  };

  const h = await (await fetch(`${B}/api/health`)).json();
  assert.deepEqual([h.supabaseConfigured, h.aiConfigured, h.sttConfigured], [true, true, true]);
  ok("health reports real configuration");
  assert.equal(
    (await post("/api/speech/analyze", good, { "Content-Type": "application/json" })).status,
    401,
  );
  ok("analyze rejects missing token");
  assert.equal(
    (
      await post("/api/speech/analyze", good, {
        Authorization: "Bearer nope",
        "Content-Type": "application/json",
      })
    ).status,
    401,
  );
  ok("analyze rejects invalid token");
  assert.equal((await post("/api/speech/analyze", { ...good, transcript: "hi" })).status, 400);
  ok("analyze validates input");
  assert.equal(
    (await post("/api/speech/analyze", { ...good, recordingPath: "someone-else/x.webm" })).status,
    403,
  );
  ok("analyze blocks other users' recording paths");

  await fetch(M + "/__mode", { method: "POST", body: "badjson" });
  assert.equal((await post("/api/speech/analyze", good)).status, 502);
  assert.equal(Object.keys(await dump()).length, 0);
  ok("AI failure returns 502 and saves nothing (no fake success)");
  await fetch(M + "/__mode", { method: "POST", body: "ok" });

  const r = await post("/api/speech/analyze", good);
  const j = await r.json();
  assert.equal(r.status, 200, JSON.stringify(j));
  assert.equal(j.measured.fillers.hard.um, 1);
  assert.equal(j.measured.pauses.longCount, 1);
  assert.equal(j.measured.paceBasis, "word_timestamps");
  assert.ok(j.overall > 0 && j.overall <= 100);
  assert.equal(j.scores.length, 6);
  ok("analyze returns measured metrics + 6 scores");
  const d = await dump();
  for (const t of [
    "practice_sessions",
    "transcripts",
    "speech_analyses",
    "performance_scores",
    "detailed_feedback",
  ])
    assert.ok(d[t]?.length, t);
  assert.ok(
    d.practice_sessions.every((x) => x.user_id === "u1") && d.performance_scores.length === 6,
  );
  ok("session, transcript, analysis, scores, feedback persisted with user_id");
  assert.match(
    d.performance_scores.find((s) => s.category === "delivery").explanation,
    /Starts at 100/,
  );
  ok("delivery score has a transparent derivation");

  const fd = (type, size) => {
    const f = new FormData();
    f.append("audio", new File([new Uint8Array(size)], "a", { type }));
    return f;
  };
  const tx = (f) =>
    fetch(B + "/api/speech/transcribe", {
      method: "POST",
      headers: { Authorization: "Bearer token-u1" },
      body: f,
    });
  assert.equal((await tx(fd("text/plain", 10))).status, 415);
  assert.equal((await tx(fd("audio/webm", 0))).status, 400);
  assert.equal((await tx(fd("audio/webm", 26 * 1048576))).status, 413);
  ok("transcribe validates type, empty and oversize files");
  const t = await (await tx(fd("audio/webm", 100))).json();
  assert.equal(t.words.length, 6);
  assert.equal(t.durationSeconds, 9);
  ok("transcribe returns text + word timestamps");

  const c = await post("/api/coach-chat", { message: "Help me" });
  assert.equal((await c.json()).answer, "Try a 3-point structure.");
  assert.equal((await dump()).coach_conversations.length, 2);
  ok("coach answers and saves both messages");
  assert.equal((await fetch(B + "/api/coach-chat")).status, 401);
  ok("coach history requires auth");

  let last = 0;
  for (let i = 0; i < 16; i++) last = (await post("/api/speech/analyze", good)).status;
  assert.equal(last, 429);
  ok("analyze is rate-limited");
  console.log(`\n${passed} API checks passed (against mock Supabase/AI/STT)`);
} catch (e) {
  console.error("FAILED:", e.message);
  process.exitCode = 1;
} finally {
  stop();
}
