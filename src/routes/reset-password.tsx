import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthShell, Field } from "../components/orato/AuthShell";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";

export const Route = createFileRoute("/reset-password")({ component: Reset });

const schema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .regex(/[A-Za-z]/, "Include a letter.")
  .regex(/\d/, "Include a number.");

function Reset() {
  const nav = useNavigate();
  const { session, loading } = useAuth();
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = schema.safeParse(pw);
    if (!p.success) return setErr(p.error.issues[0]!.message);
    setErr("");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: p.data });
    setBusy(false);
    if (error) return setErr(error.message);
    void nav({ to: "/app" });
  };
  return (
    <AuthShell
      title="Choose a new password"
      sub="Pick something at least 8 characters with a letter and a number."
    >
      {!loading && !session ? (
        <p className="text-sm text-rose-300">
          This reset link is invalid or has expired.{" "}
          <Link to="/forgot-password" className="underline">
            Request a new one
          </Link>
          .
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          <Field
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={pw}
            error={err}
            onChange={(e) => setPw(e.target.value)}
          />
          <button className="o-btn o-btn-primary w-full" disabled={busy || loading}>
            {busy ? "Saving…" : "Update password"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
