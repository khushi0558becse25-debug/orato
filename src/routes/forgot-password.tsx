import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthShell, Field } from "../components/orato/AuthShell";
import { supabase } from "../lib/supabase";

export const Route = createFileRoute("/forgot-password")({ component: Forgot });

function Forgot() {
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = z.string().trim().email().safeParse(email);
    if (!p.success) return setErr("Enter a valid email address.");
    setErr("");
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(p.data, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) setErr(error.message);
    else setDone(true);
  };
  return (
    <AuthShell
      title="Reset your password"
      sub={
        done
          ? "If an account exists for that email, a reset link is on its way."
          : "We'll email you a link to choose a new password."
      }
      footer={
        <Link to="/login" className="o-grad-text font-semibold">
          Back to log in
        </Link>
      }
    >
      {!done && (
        <form onSubmit={submit} noValidate>
          <Field
            label="Email"
            name="email"
            type="email"
            value={email}
            error={err}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="o-btn o-btn-primary w-full" disabled={busy}>
            {busy ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
