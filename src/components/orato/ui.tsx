import { animate, motion, useInView, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { scoreColor } from "../../lib/stats";

export const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const } },
};
export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.07 } } };

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center gap-2 font-display font-extrabold tracking-tight"
      style={{ fontSize: size * 0.7 }}
    >
      <span
        className="grid place-items-center rounded-xl"
        style={{ width: size, height: size, background: "linear-gradient(135deg,#7c3aed,#06b6d4)" }}
      >
        <svg
          width={size * 0.55}
          height={size * 0.55}
          viewBox="0 0 24 24"
          fill="none"
          stroke="#fff"
          strokeWidth="2.6"
          strokeLinecap="round"
        >
          <path d="M4 12v0M8 7v10M12 3v18M16 8v8M20 11v2" />
        </svg>
      </span>
      ORATO
    </span>
  );
}

export function Card({
  children,
  className = "",
  hover = false,
}: {
  children: ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return (
    <motion.div
      variants={fadeUp}
      whileHover={hover ? { y: -3 } : undefined}
      className={`o-glass p-5 ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
}: {
  value: number;
  decimals?: number;
  suffix?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => v.toFixed(decimals) + suffix);
  useEffect(() => {
    if (!inView) return undefined;
    const c = animate(mv, value, { duration: 1.1, ease: "easeOut" });
    return () => c.stop();
  }, [inView, value, mv]);
  return <motion.span ref={ref}>{text}</motion.span>;
}

export function ScoreRing({
  score,
  size = 120,
  label,
}: {
  score: number | null;
  size?: number;
  label?: string;
}) {
  const r = (size - 14) / 2,
    c = 2 * Math.PI * r;
  const col = score === null ? "#475069" : scoreColor(score);
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,.08)"
          strokeWidth="9"
          fill="none"
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={col}
          strokeWidth="9"
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - (score ?? 0) / 100) }}
          transition={{ duration: 1.2, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="font-display font-extrabold" style={{ fontSize: size * 0.3 }}>
          {score === null ? "—" : <AnimatedNumber value={score} />}
        </div>
        {label && (
          <div className="o-muted" style={{ fontSize: size * 0.1 }}>
            {label}
          </div>
        )}
      </div>
    </div>
  );
}

export function Bar({ value, color }: { value: number; color?: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <motion.div
        className="h-full rounded-full"
        style={{ background: color ?? scoreColor(value) }}
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 0.9, ease: "easeOut" }}
      />
    </div>
  );
}

export const Skeleton = ({ className = "h-24" }: { className?: string }) => (
  <div className={`o-skel ${className}`} />
);

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <motion.div
      variants={fadeUp}
      initial="hidden"
      animate="show"
      className="o-glass mx-auto max-w-xl p-10 text-center"
    >
      <motion.div
        animate={{ scale: [1, 1.08, 1] }}
        transition={{ repeat: Infinity, duration: 2.6 }}
        className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl"
        style={{ background: "linear-gradient(135deg,#7c3aed,#06b6d4)" }}
      >
        <svg
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#fff"
          strokeWidth="2.2"
          strokeLinecap="round"
        >
          <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
      </motion.div>
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="o-muted mx-auto mt-2 max-w-md text-sm">{body}</p>
      {action && <div className="mt-6">{action}</div>}
    </motion.div>
  );
}

export const PageHeader = ({
  title,
  sub,
  right,
}: {
  title: string;
  sub?: string;
  right?: ReactNode;
}) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
      {sub && <p className="o-muted mt-1 text-sm">{sub}</p>}
    </div>
    {right}
  </div>
);

export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div
    role="alert"
    className="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-200"
  >
    {message}{" "}
    {onRetry && (
      <button className="ml-2 underline" onClick={onRetry}>
        Retry
      </button>
    )}
  </div>
);
