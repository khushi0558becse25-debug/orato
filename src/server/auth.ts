import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { supabaseConfig } from "./env";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface AuthedContext {
  user: User;
  db: SupabaseClient;
}

/** Verifies the bearer token with Supabase. The returned client carries the user's JWT, so RLS applies to every query. */
export async function requireUser(request: Request): Promise<AuthedContext> {
  const cfg = supabaseConfig();
  if (!cfg) throw new HttpError(503, "Supabase is not configured on the server. See .env.example.");
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Sign in required.");
  const db = createClient(cfg.url, cfg.anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user)
    throw new HttpError(401, "Your session has expired. Please sign in again.");
  return { user: data.user, db };
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
}
