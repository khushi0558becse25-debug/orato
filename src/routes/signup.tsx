import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { AuthShell, Field } from "../components/orato/AuthShell";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";

export const Route = createFileRoute("/signup")({
  component: Signup,
  head: () => ({ meta: [{ title: "Sign up — ORATO" }] }),
});

const schema = z.object({
  name: z.string().trim().min(2, "Enter your name.").max(60),
  email: z.string().trim().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .regex(/[A-Za-z]/, "Include a letter.")
    .regex(/\d/, "Include a number."),
});

function Signup() {
  const nav = useNavigate();
  const { user, loading } = useAuth();
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [sent, setSent] = useState(false);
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
    const { data, error } = await supabase.auth.signUp({
      email: p.data.email,
      password: p.data.password,
      options: {
        data: { display_name: p.data.name },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    setBusy(false);
    if (error) return setMsg(error.message);
    if (!data.session) setSent(true); // email confirmation is enabled
  };

  if (sent)
    return (
      <AuthShell
        title="Check your email"
        sub={`We sent a verification link to ${f.email}. Open it, then log in.`}
        footer={
          <Link to="/login" className="o-grad-text font-semibold">
            Go to log in
          </Link>
        }
      >
        <div />
      </AuthShell>
    );
  return (
    <AuthShell
      title="Create your account"
      sub="Your practice data stays private to you."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="o-grad-text font-semibold">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field
          label="Name"
          name="name"
          autoComplete="name"
          value={f.name}
          error={errs["name"]}
          onChange={(e) => setF({ ...f, name: e.target.value })}
        />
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
          autoComplete="new-password"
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
          {busy ? "Creating account…" : "Sign up"}
        </button>
      </form>
    </AuthShell>
  );
}
