import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import {
  DEMO_USER,
  demoProfile,
  disableDemo,
  enableDemo,
  isDemo,
  resetDemo,
  saveDemoProfile,
} from "./demo";

export interface Profile {
  id: string;
  display_name: string | null;
  recording_consent: boolean;
  daily_goal_minutes: number;
}
interface Ctx {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  demo: boolean;
  startDemo: () => void;
  exitDemo: () => void;
  resetDemoData: () => void;
}
const AuthCtx = createContext<Ctx>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  refreshProfile: async () => {},
  demo: false,
  startDemo: () => {},
  exitDemo: () => {},
  resetDemoData: () => {},
});
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);

  const loadProfile = async (uid: string | undefined) => {
    if (isDemo()) return;
    if (!uid) return setProfile(null);
    const { data } = await supabase
      .from("profiles")
      .select("id, display_name, recording_consent, daily_goal_minutes")
      .eq("id", uid)
      .maybeSingle();
    setProfile(data as Profile | null);
  };

  useEffect(() => {
    if (isDemo()) {
      setDemo(true);
      setProfile(demoProfile());
      setLoading(false);
      return undefined;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      void loadProfile(data.session?.user.id).finally(() => setLoading(false));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      void loadProfile(s?.user.id);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const startDemo = () => {
    enableDemo();
    setDemo(true);
    setProfile(demoProfile());
    setLoading(false);
  };
  const exitDemo = () => {
    disableDemo();
    setDemo(false);
    setProfile(null);
    window.location.assign("/");
  };

  return (
    <AuthCtx.Provider
      value={{
        session,
        user: demo ? (DEMO_USER as unknown as User) : (session?.user ?? null),
        profile,
        loading,
        refreshProfile: async () => {
          if (demo) setProfile(demoProfile());
          else await loadProfile(session?.user.id);
        },
        demo,
        startDemo,
        exitDemo,
        resetDemoData: () => {
          resetDemo();
          window.location.reload();
        },
      }}
    >
      {children}
    </AuthCtx.Provider>
  );
}
