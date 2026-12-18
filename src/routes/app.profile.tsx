import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { Card, PageHeader } from "../components/orato/ui";
import { Field } from "../components/orato/AuthShell";
import { useAuth } from "../lib/auth";
import { supabase } from "../lib/supabase";
import { saveDemoProfile } from "../lib/demo";

export const Route = createFileRoute("/app/profile")({
  component: Profile,
  head: () => ({ meta: [{ title: "Profile — ORATO" }] }),
});

function Profile() {
  const { user, profile, refreshProfile, demo } = useAuth();
  const [name, setName] = useState("");
  const [goal, setGoal] = useState(5);
  const [consent, setConsent] = useState(false);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (profile) {
      setName(profile.display_name ?? "");
      setGoal(profile.daily_goal_minutes);
      setConsent(profile.recording_consent);
    }
  }, [profile]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = z
      .object({
        name: z.string().trim().min(2, "Name is too short.").max(60),
        goal: z.number().int().min(1).max(120),
      })
      .safeParse({ name, goal });
    if (!p.success) return void toast.error(p.error.issues[0]!.message);
    if (demo) {
      saveDemoProfile({
        id: "demo",
        display_name: p.data.name,
        daily_goal_minutes: p.data.goal,
        recording_consent: false,
      });
      toast.success("Saved in this browser (demo mode)");
      await refreshProfile();
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        display_name: p.data.name,
        daily_goal_minutes: p.data.goal,
        recording_consent: consent,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user!.id);
    setBusy(false);
    if (error) toast.error("Could not save your profile.");
    else {
      toast.success("Profile saved");
      await refreshProfile();
    }
  };
  const changePw = async () => {
    if (demo) return void toast.info("Password changes are not available in demo mode.");
    const p = z
      .string()
      .min(8)
      .regex(/[A-Za-z]/)
      .regex(/\d/)
      .safeParse(pw);
    if (!p.success) return void toast.error("Use 8+ characters with a letter and a number.");
    const { error } = await supabase.auth.updateUser({ password: pw });
    if (error) toast.error(error.message);
    else {
      toast.success("Password updated");
      setPw("");
    }
  };
  return (
    <>
      <PageHeader title="Profile" sub={user?.email ?? ""} />
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <form onSubmit={save}>
            <Field
              label="Display name"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Field
              label="Daily practice goal (minutes)"
              name="goal"
              type="number"
              min={1}
              max={120}
              value={goal}
              onChange={(e) => setGoal(Number(e.target.value))}
            />
            <label className="mb-5 flex cursor-pointer items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                <b>Keep my audio recordings.</b>
                <br />
                <span className="o-muted">
                  Off by default. When on, recordings are stored privately under your account and
                  only you can access them. When off, audio is transcribed and not stored.
                </span>
              </span>
            </label>
            <button className="o-btn o-btn-primary" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </button>
          </form>
        </Card>
        <Card>
          <h3 className="mb-4 font-bold">Change password</h3>
          <Field
            label="New password"
            name="pw"
            type="password"
            autoComplete="new-password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
          <button className="o-btn o-btn-ghost" onClick={() => void changePw()}>
            Update password
          </button>
        </Card>
      </div>
    </>
  );
}
