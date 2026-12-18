import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Bot, History, LayoutDashboard, LogOut, Mic, TrendingUp, User } from "lucide-react";
import { useEffect } from "react";
import { Logo, Skeleton } from "../components/orato/ui";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";

export const Route = createFileRoute("/app")({ component: AppLayout });

const NAV = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/app/practice", label: "Practice", icon: Mic },
  { to: "/app/history", label: "History", icon: History },
  { to: "/app/progress", label: "Progress", icon: TrendingUp },
  { to: "/app/coach", label: "Coach", icon: Bot },
  { to: "/app/profile", label: "Profile", icon: User },
] as const;

function AppLayout() {
  const { user, profile, loading, demo, exitDemo, resetDemoData } = useAuth();
  const nav = useNavigate();
  const path = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    if (!loading && !user) void nav({ to: "/login" });
  }, [loading, user, nav]);

  if (loading || !user)
    return (
      <div className="o-aurora min-h-screen p-8">
        <Skeleton className="mx-auto h-10 max-w-md" />
      </div>
    );
  const active = (n: (typeof NAV)[number]) =>
    "exact" in n && n.exact ? path === n.to : path.startsWith(n.to);
  const name = profile?.display_name ?? user.email?.split("@")[0] ?? "You";

  return (
    <div className="o-aurora min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-white/10 bg-[#0a0f1f]/80 p-4 backdrop-blur md:flex">
        <Link to="/app" className="mb-8 mt-2 px-2">
          <Logo />
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className="relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors hover:bg-white/5"
            >
              {active(n) && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-500/25 to-cyan-400/15 ring-1 ring-white/10"
                  transition={{ type: "spring", stiffness: 400, damping: 32 }}
                />
              )}
              <n.icon size={18} className="relative" />
              <span className="relative">{n.label}</span>
            </Link>
          ))}
        </nav>
        <div className="o-glass flex items-center justify-between gap-2 p-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">{name}</div>
            <div className="o-muted truncate text-xs">{user.email}</div>
          </div>
          <button
            aria-label="Log out"
            title="Log out"
            className="o-btn o-btn-ghost !p-2"
            onClick={() =>
              demo ? exitDemo() : void supabase.auth.signOut().then(() => nav({ to: "/" }))
            }
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-white/10 bg-[#0a0f1f]/95 px-1 py-1.5 backdrop-blur md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10px] ${active(n) ? "text-cyan-300" : "o-muted"}`}
          >
            <n.icon size={20} />
            {n.label}
          </Link>
        ))}
      </nav>
      {demo && (
        <div className="fixed inset-x-0 top-0 z-40 flex flex-wrap items-center justify-center gap-3 bg-amber-500/15 px-3 py-1.5 text-center text-xs text-amber-100 backdrop-blur md:left-60">
          <span>
            <b>Demo mode</b> — sample data stored only in this browser. No login, no server.
          </span>
          <button className="underline" onClick={resetDemoData}>
            Reset sample data
          </button>
          <button className="underline" onClick={exitDemo}>
            Exit demo
          </button>
        </div>
      )}
      <main
        className={`px-4 pb-28 md:ml-60 md:px-8 md:pb-10 ${demo ? "pt-16 md:pt-16" : "pt-6 md:pt-8"}`}
      >
        <motion.div
          key={path}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mx-auto max-w-6xl"
        >
          <Outlet />
        </motion.div>
      </main>
    </div>
  );
}
