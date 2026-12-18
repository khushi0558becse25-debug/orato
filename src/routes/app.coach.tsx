import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ErrorBox, PageHeader } from "../components/orato/ui";
import { coachHistory, coachSend } from "../lib/api";
import { useAuth } from "../lib/auth";

export const Route = createFileRoute("/app/coach")({
  component: Coach,
  head: () => ({ meta: [{ title: "AI Coach — ORATO" }] }),
});

const SUGGEST = [
  "Explain my latest report",
  "What are my recurring weaknesses?",
  "Suggest a practice topic for me",
  "Help me prepare a 3-minute speech",
  "How do I stop using filler words?",
  "Prepare me for a debate",
];
type Msg = { role: "user" | "assistant"; content: string };

function Coach() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const hist = useQuery({ queryKey: ["coach", user?.id], queryFn: coachHistory, enabled: !!user });
  const [pending, setPending] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const send = useMutation({
    mutationFn: coachSend,
    onMutate: (m) => setPending(m),
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: ["coach"] });
      setPending(null);
    },
  });
  const msgs: Msg[] = [
    ...(hist.data?.messages ?? []),
    ...(pending ? [{ role: "user" as const, content: pending }] : []),
  ];
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs.length, send.isPending]);
  const go = (t: string) => {
    const m = t.trim();
    if (!m || send.isPending) return;
    setInput("");
    send.mutate(m);
  };

  return (
    <>
      <PageHeader
        title="AI Coach"
        sub="Ask anything about speaking. The coach can see your saved scores and recurring weaknesses."
      />
      <div className="o-glass flex h-[calc(100vh-15rem)] min-h-[420px] flex-col md:h-[calc(100vh-12rem)]">
        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          {hist.isLoading && <div className="o-muted text-sm">Loading conversation…</div>}
          {hist.error && (
            <ErrorBox
              message="Could not load your conversation."
              onRetry={() => void hist.refetch()}
            />
          )}
          {!hist.isLoading && msgs.length === 0 && (
            <div className="grid h-full place-items-center text-center">
              <div>
                <h3 className="text-lg font-bold">What would you like to work on?</h3>
                <div className="mt-4 flex max-w-xl flex-wrap justify-center gap-2">
                  {SUGGEST.map((s) => (
                    <button
                      key={s}
                      className="o-btn o-btn-ghost !py-2 text-sm"
                      onClick={() => go(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <AnimatePresence initial={false}>
            {msgs.map((m, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-gradient-to-br from-violet-600 to-cyan-600 text-white" : "bg-white/7 ring-1 ring-white/10"}`}
                >
                  {m.content}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {send.isPending && (
            <div className="flex gap-1 px-2" aria-label="Coach is typing">
              {[0, 1, 2].map((d) => (
                <motion.span
                  key={d}
                  className="h-2 w-2 rounded-full bg-cyan-300"
                  animate={{ opacity: [0.2, 1, 0.2] }}
                  transition={{ repeat: Infinity, duration: 1, delay: d * 0.2 }}
                />
              ))}
            </div>
          )}
          {send.error && <ErrorBox message={(send.error as Error).message} />}
          <div ref={end} />
        </div>
        <form
          className="flex gap-2 border-t border-white/10 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            go(input);
          }}
        >
          <input
            className="o-input"
            placeholder="Ask your coach…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={4000}
            aria-label="Message the coach"
          />
          <button
            className="o-btn o-btn-primary"
            disabled={send.isPending || !input.trim()}
            aria-label="Send"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </>
  );
}
