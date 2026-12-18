import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AuthShell, Field } from "../components/orato/AuthShell";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";

export const Route = createFileRoute("/login")({
  component: Login,
  head: () => ({ meta: [{ title: "Log in — ORATO" }] }),
});

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

function Login() {
  const nav = useNavigate();
  const { user, loading, startDemo } = useAuth();
  const [f, setF] = useState({ email: "", password: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!loading && user) void nav({ to: "/app" });
  }, [user, loading, nav]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg("");
    const p = schema.safeParse(f);
    if (!p.success)
      return setErrs(Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
    setErrs({});
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword(p.data);
    setBusy(false);
    if (error)
      setMsg(
        /confirm/i.test(error.message)
          ? "Please verify your email first — check your inbox."
          : "Incorrect email or password.",
      );
  };

  return (
    <AuthShell
      title="Welcome back"
      sub="Log in to continue your practice."
      footer={
        <>
          New to ORATO?{" "}
          <Link to="/signup" className="o-grad-text font-semibold">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={f.email}
          error={errs["email"]}
          onChange={(e) => setF({ ...f, email: e.target.value })}
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={f.password}
          error={errs["password"]}
          onChange={(e) => setF({ ...f, password: e.target.value })}
        />
        {msg && (
          <p role="alert" className="mb-3 text-sm text-rose-300">
            {msg}
          </p>
        )}
        <button className="o-btn o-btn-primary w-full" disabled={busy}>
          {busy ? "Signing in…" : "Log in"}
        </button>
        <Link
          to="/forgot-password"
          className="o-muted mt-4 block text-center text-sm hover:text-white"
        >
          Forgot your password?
        </Link>
      </form>
    </AuthShell>
  );
}
