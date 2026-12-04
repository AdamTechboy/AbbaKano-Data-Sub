/**
 * In-process sliding-window rate limiter.
 *
 * Suitable for the single-region Vercel deployment; for multi-region scale
 * swap the store for Redis/Upstash (see docs/SECURITY.md). Buckets are keyed
 * by route + identity and cleaned periodically.
 */

interface Bucket {
  hits: number[];
}

const store = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

let lastSweep = Date.now();

function sweep(now: number, windowMs: number): void {
  if (now - lastSweep < windowMs) return;
  lastSweep = now;
  for (const [key, bucket] of store) {
    bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
    if (bucket.hits.length === 0) store.delete(key);
  }
  if (store.size > MAX_KEYS) {
    // drop oldest half under pathological load
    const keys = Array.from(store.keys()).slice(0, Math.floor(store.size / 2));
    keys.forEach((k) => store.delete(k));
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now, windowMs);
  const bucket = store.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.hits.push(now);
  store.set(key, bucket);
  return { allowed: true, remaining: limit - bucket.hits.length, retryAfterSeconds: 0 };
}

export const RateLimits = {
  auth: { limit: 10, windowMs: 60_000 },
  purchase: { limit: 12, windowMs: 60_000 },
  wallet: { limit: 20, windowMs: 60_000 },
  read: { limit: 120, windowMs: 60_000 },
  admin: { limit: 240, windowMs: 60_000 },
  pin: { limit: 8, windowMs: 60_000 },
} as const;
