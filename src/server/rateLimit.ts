import { HttpError } from "./auth";

// In-memory sliding window. Per-instance only: on multi-instance/serverless deployments
// use a shared store (e.g. Upstash/Redis) for strict limits.
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max)
    throw new HttpError(429, "Too many requests. Please wait a moment and try again.");
  recent.push(now);
  hits.set(key, recent);
}
