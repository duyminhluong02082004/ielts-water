/**
 * QA-02 — a small fixed-window rate limiter, in memory, with no dependencies.
 *
 * **Why not `@nestjs/throttler`.** Same reasoning as `ACC-01` §2 chose scrypt
 * over argon2: this repository has already lost four CI runs to a lockfile
 * that resolved differently on Windows and Linux, and every dependency added
 * is another chance of that. This is sixty lines and it is the whole feature.
 *
 * **What this honestly is, and is not.** It is a backstop against a script
 * hammering one endpoint from one address. It is **not** distributed: the
 * counters live in this process, so they reset on restart and each instance
 * counts separately. On a single instance — which is what `DEP-01` is
 * scoping — that is the real behaviour and it is worth having. The moment
 * there are two instances it becomes approximately half as strict, which is a
 * degradation rather than a failure. `DEP-02` is where a shared store or a
 * limiter at the reverse proxy belongs, and the ACC-01/QA-02 records say so
 * rather than leaving a future reader to assume this is airtight.
 *
 * Fixed window rather than sliding: a sliding window needs a timestamp list
 * per key, and the extra precision buys nothing against the thing being
 * stopped. The cost is that a caller can spend two windows' worth of requests
 * across a boundary, which for these limits is not worth a data structure.
 */

export type RateLimitRule = {
  /** Requests allowed per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
};

export type RateLimitDecision = {
  allowed: boolean;
  /** Seconds until the window resets — for the `Retry-After` header. */
  retryAfterSeconds: number;
};

type Counter = { count: number; resetAt: number };

export class RateLimiter {
  private readonly counters = new Map<string, Counter>();
  /** Bounds memory: beyond this, the oldest windows are dropped. */
  private readonly maxKeys: number;

  constructor(maxKeys = 50_000) {
    this.maxKeys = maxKeys;
  }

  check(key: string, rule: RateLimitRule, now = Date.now()): RateLimitDecision {
    const existing = this.counters.get(key);

    if (!existing || existing.resetAt <= now) {
      this.evictIfNeeded();
      this.counters.set(key, { count: 1, resetAt: now + rule.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }

    existing.count += 1;

    if (existing.count > rule.limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  /**
   * Drops expired entries, and if that is not enough, the oldest windows.
   *
   * Without a bound, a flood from many addresses turns the limiter itself into
   * the denial of service it was added to prevent — the map would grow one
   * entry per source address and never shrink.
   */
  private evictIfNeeded(now = Date.now()): void {
    if (this.counters.size < this.maxKeys) return;

    for (const [key, counter] of this.counters) {
      if (counter.resetAt <= now) this.counters.delete(key);
    }

    if (this.counters.size < this.maxKeys) return;

    // Still full: drop the entries closest to expiry. Map iterates in
    // insertion order, which for fixed windows is close enough to age order.
    let toDrop = Math.ceil(this.maxKeys / 10);
    for (const key of this.counters.keys()) {
      if (toDrop-- <= 0) break;
      this.counters.delete(key);
    }
  }

  /** Test seam. */
  reset(): void {
    this.counters.clear();
  }
}

/**
 * Three tiers, and the reasoning for each ceiling.
 *
 * These are deliberately high enough that no real learner meets them and no
 * legitimate check run trips over them, and low enough that an automated
 * abuser is cut off within seconds. A limit tight enough to inconvenience a
 * person is a limit somebody disables.
 */
export const RATE_LIMIT_RULES = {
  /**
   * Everything not named below. A learner clicking quickly might do a few per
   * second; a thousand a minute is a script.
   */
  default: { limit: 1_000, windowMs: 60_000 },

  /**
   * Sign-in, registration, password change, reactivation. `ACC-01` §6 already
   * locks an *account* after eight failed attempts; this is the address-level
   * backstop for someone spreading attempts across many accounts, which
   * per-account throttling cannot see.
   */
  auth: { limit: 200, windowMs: 60_000 },

  /**
   * Routes that cost money or do real work per call. `POST /quick-translate`
   * proxies a paid third-party API and — as `QA-05` §4 records — is not behind
   * a session, so until that is decided this ceiling is the only thing
   * standing between the endpoint and the project's translation bill.
   */
  expensive: { limit: 60, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitTier = keyof typeof RATE_LIMIT_RULES;

/** Which tier a path falls into. Longest-prefix wins; order matters. */
export function tierForPath(path: string, method: string = "GET"): RateLimitTier {
  if (path.includes("/quick-translate")) return "expensive";
  // PLAN-01: writes a row per call; the service also caps rows per learner per day.
  if (path.includes("/placement/submit")) return "expensive";
  // PREM-01: opens a payOS link, and generating a coach note (POST) calls a paid model; both also have their own per-learner caps.
  // Reading the saved note (GET) is a plain read and stays on the default tier.
  if (path.includes("/premium/checkout")) return "expensive";
  if (path.includes("/learner/coach") && method.toUpperCase() === "POST") return "expensive";
  if (path.includes("/auth/")) return "auth";
  return "default";
}
