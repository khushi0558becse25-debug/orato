# ORATO — Speak better. Perform stronger.

AI speech coaching: record or upload a speech, get measured delivery metrics plus an evidence-based AI evaluation, track progress, export a PDF, and talk to an AI coach that knows your history.

**Public deployed app:** https://orato-speaking-studio.lovable.app

Stack: TanStack Start (React 19, Vite), Tailwind v4, Framer Motion, Recharts, Supabase (Auth, Postgres, Storage), jsPDF.

## Quick look without any setup: demo mode
`npm install && npm run dev`, then click **Try demo — no login** on the landing or login page. No account, Supabase or API keys needed.
- Eight clearly labelled **sample** sessions fill the dashboard, history, progress and reports (PDF export works).
- You can record with the microphone (browser speech recognition, Chrome/Edge) or type a response in the Practice Studio. Delivery metrics are really measured; the other scores are simple rule-based estimates, labelled as **not AI**.
- The coach gives offline, rule-based tips (labelled). Audio-file upload needs a real speech-to-text service and is unavailable in demo mode.
- Everything is stored in this browser only. Use "Reset sample data" or "Exit demo" in the banner.

## 1. Setup (real accounts, AI and storage)
1. `npm install`
2. Create a free project at supabase.com. In **SQL Editor**, run `supabase/migrations/0001_init.sql`.
3. **Authentication → URL Configuration**: Site URL `http://localhost:5173`; add redirect URLs `http://localhost:5173/login` and `http://localhost:5173/reset-password` (plus your production URLs). Email confirmation is optional; if on, new users must verify first.
4. `cp .env.example .env` and fill in the values below.
5. `npm run dev`

## 2. Environment variables
| Variable | Where | Needed for |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | browser + server | Auth and data (public by design; RLS protects data) |
| `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL` | server only | Report writing and coach (any OpenAI-compatible API) |
| `STT_API_KEY`, `STT_BASE_URL`, `STT_MODEL` | server only | Transcription with word timestamps (Whisper-compatible) |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | Not used by the current code; do not set it unless you add admin features |

Only `VITE_*` variables reach the browser. AI/STT keys stay on the server.

## 3. Costs and external services
- Supabase: free tier is enough to start.
- AI key and speech-to-text key: usually paid per use (e.g. OpenAI). Without STT, recording falls back to your browser's built-in recognition (Chrome/Edge/Safari), which has no word timestamps, so pause counts are unavailable and pace is approximate. Audio upload requires STT.

## 4. Tests
- `npm test` — unit tests (metrics, stats, PDF)
- `npm run test:api` — API integration test against **mock** Supabase/AI/STT services
- `npm run build`, `npx tsc --noEmit`

## 5. Deploy
`npm run build`. Set the environment variables on your host. The project's default build targets Cloudflare Workers (see `wrangler.jsonc`); server env vars must be available to the Worker. For a plain Node host, build with a Node Nitro preset instead. Add your production URL to Supabase redirect URLs.

## Notes on analysis honesty
Pace, pauses, fillers and repetitions are computed from the transcript/word timestamps. Content, structure, language and communication scores are AI judgments of the transcript text. ORATO does not assess tone, pronunciation, eye contact or body language. Speech-to-text engines often drop "um/uh", so filler counts are a lower bound.
