import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { FORMATS } from "../lib/formats";
import { Logo, fadeUp, stagger } from "../components/orato/ui";
import { useAuth } from "../lib/auth";

export const Route = createFileRoute("/")({
  component: Landing,
  head: () => ({
    meta: [
      { title: "ORATO — Speak better. Perform stronger." },
      {
        name: "description",
        content:
          "Record a speech, get a measured and AI-evaluated report, track your progress and train with an AI communication coach.",
      },
    ],
  }),
});

const FEATURES = [
  [
    "Measured delivery",
    "Words per minute, pauses and filler words computed from real word timestamps, never guessed.",
  ],
  [
    "Evidence-based feedback",
    "Content, structure and language feedback quoting your own transcript, with better alternative sentences.",
  ],
  [
    "Reports you keep",
    "Every analysis is saved privately to your account, with a downloadable PDF.",
  ],
  [
    "AI coach with memory",
    "Ask questions and get advice grounded in your own practice history and recurring weaknesses.",
  ],
];

function Landing() {
  const { user, startDemo } = useAuth();
  const nav = useNavigate();
  return (
    <div className="o-aurora min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Link to="/app" className="o-btn o-btn-primary">
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="o-btn o-btn-ghost">
                Log in
              </Link>
              <Link to="/signup" className="o-btn o-btn-primary">
                Get started
              </Link>
            </>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-5">
        <motion.section
          variants={stagger}
          initial="hidden"
          animate="show"
          className="py-16 text-center sm:py-24"
        >
          <motion.p
            variants={fadeUp}
            className="o-muted mb-4 text-sm font-semibold uppercase tracking-widest"
          >
            AI communication coaching
          </motion.p>
          <motion.h1
            variants={fadeUp}
            className="font-display mx-auto max-w-3xl text-4xl font-extrabold leading-tight sm:text-6xl"
          >
            Speak better. <span className="o-grad-text">Perform stronger.</span>
          </motion.h1>
          <motion.p variants={fadeUp} className="o-muted mx-auto mt-5 max-w-xl">
            Practise speeches, debates, interviews and more. Get a detailed report that separates
            what was measured from what the AI judged.
          </motion.p>
          <motion.div variants={fadeUp} className="mt-8 flex justify-center gap-3">
            <Link to={user ? "/app/practice" : "/signup"} className="o-btn o-btn-primary px-6 py-3">
              Start practising
            </Link>
            {!user && (
              <button
                className="o-btn o-btn-ghost px-6 py-3"
                onClick={() => {
                  startDemo();
                  void nav({ to: "/app" });
                }}
              >
                Try demo — no login
              </button>
            )}
            <a href="#formats" className="o-btn o-btn-ghost px-6 py-3">
              See formats
            </a>
          </motion.div>
        </motion.section>
        <motion.section
          variants={stagger}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true }}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {FEATURES.map(([t, d]) => (
            <motion.div key={t} variants={fadeUp} whileHover={{ y: -4 }} className="o-glass p-5">
              <h3 className="font-bold">{t}</h3>
              <p className="o-muted mt-2 text-sm">{d}</p>
            </motion.div>
          ))}
        </motion.section>
        <section id="formats" className="py-20">
          <h2 className="text-center text-3xl font-extrabold">{FORMATS.length} practice formats</h2>
          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          >
            {FORMATS.map((f) => (
              <motion.div
                key={f.name}
                variants={fadeUp}
                whileHover={{ y: -3 }}
                className="o-glass p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-violet-500/20 text-lg">
                    {f.icon}
                  </span>
                  <strong>{f.name}</strong>
                </div>
                <p className="o-muted mt-2 text-sm">{f.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </section>
      </main>
      <footer className="o-muted border-t border-white/10 py-6 text-center text-xs">
        ORATO — Speak better. Perform stronger.
      </footer>
    </div>
  );
}
