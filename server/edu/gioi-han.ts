/**
 * A small sliding-window rate limiter kept in the memory of one process (the shared helper of the public-facing
 * endpoints: the intake gate D2-03a, later the public pages). It is a brake against a form that is hammered, not a
 * security boundary: a restart empties it and each instance counts alone (the application warns the same about its
 * other memory-backed parts). The key is whatever the caller counts by (a client address, a phone number); the limiter
 * never stores more than the key and a list of times, and a key with no recent hit is forgotten.
 */
export interface RateLimiter {
  /** Counts one hit for `key`; false when the key is already at the limit inside the window. */
  hit(key: string, now?: number): boolean;
  /** Forgets everything (tests). */
  reset(): void;
}

export function createRateLimiter(
  limit: number,
  windowMs: number,
  maxKeys = 10_000,
): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    hit(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.delete(key);
      hits.set(key, recent);
      // Keep the map small: drop the oldest keys first (insertion order).
      while (hits.size > maxKeys) {
        const oldest = hits.keys().next().value;
        if (oldest === undefined) break;
        hits.delete(oldest);
      }
      return true;
    },
    reset() {
      hits.clear();
    },
  };
}

/** A positive integer from the environment, or the default when it is missing or not a number. */
export function envInt(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
