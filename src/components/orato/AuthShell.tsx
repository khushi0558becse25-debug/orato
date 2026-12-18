import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Logo } from "./ui";
import { supabaseReady } from "../../lib/supabase";

export function AuthShell({
  title,
  sub,
  children,
  footer,
}: {
  title: string;
  sub: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="o-aurora grid min-h-screen place-items-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        <Link to="/" className="mb-8 flex justify-center">
          <Logo size={36} />
        </Link>
        <div className="o-glass p-7 sm:p-8">
          <h1 className="text-2xl font-extrabold">{title}</h1>
          <p className="o-muted mb-6 mt-1 text-sm">{sub}</p>
          {!supabaseReady && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200"
            >
              Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see
              .env.example) and restart.
            </div>
          )}
          {children}
        </div>
        {footer && <p className="o-muted mt-5 text-center text-sm">{footer}</p>}
      </motion.div>
    </div>
  );
}

export function Field({
  label,
  error,
  ...p
}: { label: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="mb-4">
      <label className="o-label" htmlFor={p.id ?? p.name}>
        {label}
      </label>
      <input className="o-input" id={p.id ?? p.name} aria-invalid={!!error} {...p} />
      {error && <p className="mt-1 text-xs text-rose-300">{error}</p>}
    </div>
  );
}
