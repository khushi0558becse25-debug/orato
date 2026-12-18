import { createClient } from "@supabase/supabase-js";

const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const anon = import.meta.env["VITE_SUPABASE_ANON_KEY"] as string | undefined;

export const supabaseReady = Boolean(url && anon);
// Only the public anon key is ever used in the browser; row-level security protects data.
export const supabase = createClient(url ?? "http://localhost:54321", anon ?? "missing-anon-key", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});
