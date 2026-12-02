import "server-only";

const buckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Small per-process limiter. Supabase Auth also rate-limits; this only adds friction to
 * scripted credential attempts. Not distributed — replace with Redis for multi-instance hosting.
 */
export function checkRateLimit(key: string, limit = 12, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

export function clearRateLimit(key: string) {
  buckets.delete(key);
}
