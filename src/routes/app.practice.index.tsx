import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Clock } from "lucide-react";
import { PageHeader, fadeUp, stagger } from "../components/orato/ui";
import { FORMATS } from "../lib/formats";

export const Route = createFileRoute("/app/practice/")({
  component: PracticeIndex,
  head: () => ({ meta: [{ title: "Practice — ORATO" }] }),
});

function PracticeIndex() {
  return (
    <>
      <PageHeader
        title="Practice Studio"
        sub="Pick a format. Each has its own topics, timing and focus areas."
      />
      <motion.div
        variants={stagger}
        initial="hidden"
        animate="show"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {FORMATS.map((f) => (
          <motion.div
            key={f.name}
            variants={fadeUp}
            whileHover={{ y: -4 }}
            whileTap={{ scale: 0.98 }}
          >
            <Link
              to="/app/practice/$format"
              params={{ format: f.name }}
              search={{ topic: undefined }}
              className="o-glass block h-full p-5"
            >
              <div className="mb-3 flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-500/20 text-lg">
                  {f.icon}
                </span>
                <strong className="text-lg">{f.name}</strong>
              </div>
              <p className="o-muted text-sm">{f.desc}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {f.focus.map((x) => (
                  <span key={x} className="rounded-full bg-white/5 px-2 py-0.5 text-[11px] o-muted">
                    {x}
                  </span>
                ))}
              </div>
              <div className="o-muted mt-3 flex items-center gap-1 text-xs">
                <Clock size={12} />
                {f.prep ? `${f.prep}s prep · ` : ""}
                {Math.round((f.limit / 60) * 10) / 10} min
              </div>
            </Link>
          </motion.div>
        ))}
      </motion.div>
    </>
  );
}
