import crypto from "node:crypto";

const memoryCache = new Map<string, { value: unknown; expiresAt: number }>();

export function hashRequest(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 20);
}

export function cacheGet<T>(key: string): T | null {
  const hit = memoryCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return hit.value as T;
}

export function cacheSet(key: string, value: unknown, ttlMs = 10 * 60 * 1000): void {
  if (memoryCache.size > 200) {
    const first = memoryCache.keys().next().value;
    if (first) memoryCache.delete(first);
  }
  memoryCache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

const rateBuckets = new Map<string, number[]>();

export function allowRequest(key: string, limit = 15, windowMs = 60_000): boolean {
  const now = Date.now();
  // Visitors who have gone quiet are forgotten, or this would grow for as long as the server runs.
  if (rateBuckets.size > 2000) for (const [k, seen] of rateBuckets) if (now - seen[seen.length - 1] >= windowMs) rateBuckets.delete(k);
  const list = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
  if (list.length >= limit) {
    rateBuckets.set(key, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(key, list);
  return true;
}
