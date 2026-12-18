const get = (k: string) =>
  (typeof process !== "undefined" ? process.env[k] : undefined) || undefined;

export function supabaseConfig() {
  const url = get("VITE_SUPABASE_URL") ?? get("SUPABASE_URL");
  const anonKey = get("VITE_SUPABASE_ANON_KEY") ?? get("SUPABASE_ANON_KEY");
  return url && anonKey ? { url, anonKey } : null;
}
export function aiConfig() {
  const apiKey = get("AI_API_KEY");
  if (!apiKey) return null;
  return {
    baseUrl: (get("AI_BASE_URL") ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    apiKey,
    model: get("AI_MODEL") ?? "gpt-4o-mini",
  };
}
export function sttConfig() {
  const apiKey = get("STT_API_KEY");
  if (!apiKey) return null;
  return {
    baseUrl: (get("STT_BASE_URL") ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    apiKey,
    model: get("STT_MODEL") ?? "whisper-1",
  };
}
