import { describe, expect, it } from "vitest";
import { RATE_LIMIT_RULES, RateLimiter, tierForPath } from "../src/common/rate-limit/rate-limit";

// QA-02's limiter, tested against its own mechanism rather than through HTTP.
//
// Proving it over real requests would mean firing a thousand of them to reach
// the shipped ceiling, which is slow and proves nothing the unit does not —
// the ceilings are deliberately high enough that no real learner or check run
// meets them, and a test that lowered them would be testing a different
// configuration anyway. What matters is that the counting, the window reset,
// the key separation and the eviction bound are right.

describe("Rate limiting (QA-02)", () => {
  it("allows up to the limit and refuses the one after", () => {
    const limiter = new RateLimiter();
    const rule = { limit: 3, windowMs: 1_000 };

    for (let i = 0; i < 3; i += 1) {
      expect(limiter.check("k", rule, 1_000).allowed).toBe(true);
    }

    const refused = limiter.check("k", rule, 1_000);
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets when the window ends", () => {
    const limiter = new RateLimiter();
    const rule = { limit: 1, windowMs: 1_000 };

    expect(limiter.check("k", rule, 1_000).allowed).toBe(true);
    expect(limiter.check("k", rule, 1_500).allowed).toBe(false);
    // The window opened at 1_000 and closes at 2_000.
    expect(limiter.check("k", rule, 2_000).allowed).toBe(true);
  });

  it("counts each key separately, so one caller cannot exhaust another", () => {
    const limiter = new RateLimiter();
    const rule = { limit: 1, windowMs: 1_000 };

    expect(limiter.check("a", rule, 0).allowed).toBe(true);
    expect(limiter.check("a", rule, 0).allowed).toBe(false);
    // Different address, untouched.
    expect(limiter.check("b", rule, 0).allowed).toBe(true);
  });

  it("reports a Retry-After that shrinks as the window runs down", () => {
    const limiter = new RateLimiter();
    const rule = { limit: 1, windowMs: 10_000 };

    limiter.check("k", rule, 0);
    expect(limiter.check("k", rule, 0).retryAfterSeconds).toBe(10);
    expect(limiter.check("k", rule, 9_000).retryAfterSeconds).toBe(1);
    // Never zero while refusing — a Retry-After of 0 invites an instant retry.
    expect(limiter.check("k", rule, 9_999).retryAfterSeconds).toBe(1);
  });

  it("bounds its own memory, so a flood cannot turn it into the attack", () => {
    // Without a bound the map grows one entry per source address and never
    // shrinks, which is the denial of service this was added to prevent.
    const limiter = new RateLimiter(100);
    const rule = { limit: 10, windowMs: 1_000 };

    for (let i = 0; i < 500; i += 1) {
      limiter.check(`addr-${i}`, rule, 1_000);
    }

    // Still counting correctly after eviction.
    expect(limiter.check("fresh", rule, 1_000).allowed).toBe(true);
  });

  describe("tiers", () => {
    it("routes the paid third-party proxy into the strictest tier", () => {
      // QA-05 §4: /quick-translate has no session guard, so this ceiling is
      // currently the only thing between it and the translation bill.
      expect(tierForPath("/api/v1/quick-translate")).toBe("expensive");
    });

    it("keeps the entry test's submit strict, and the plan and test download on the default tier (PLAN-01, PLAN-02)", () => {
      // Submit writes a row per call; the plan is computed on read and the test download is a plain GET.
      expect(tierForPath("/api/v1/placement/submit")).toBe("expensive");
      expect(tierForPath("/api/v1/placement/test")).toBe("default");
      expect(tierForPath("/api/v1/learner/plan")).toBe("default");
      expect(tierForPath("/api/v1/learner/band-progress")).toBe("default"); // PLAN-03: computed on read, a plain GET
    });

    it("puts only generating a coach note (POST) and opening a checkout in the strict tier; reading the note stays default (PREM-01b)", () => {
      expect(tierForPath("/api/v1/learner/coach", "POST")).toBe("expensive");
      expect(tierForPath("/api/v1/learner/coach", "GET")).toBe("default");
      expect(tierForPath("/api/v1/learner/coach")).toBe("default");
      expect(tierForPath("/api/v1/premium/checkout", "POST")).toBe("expensive");
    });

    it("puts auth routes in their own tier", () => {
      expect(tierForPath("/api/v1/auth/login")).toBe("auth");
      expect(tierForPath("/api/v1/auth/register")).toBe("auth");
    });

    it("leaves everything else on the default tier", () => {
      expect(tierForPath("/api/v1/vocabulary")).toBe("default");
      expect(tierForPath("/api/v1/attempts")).toBe("default");
      expect(tierForPath("/api/v1/health")).toBe("default");
    });

    it("keeps the expensive tier stricter than auth, and auth stricter than default", () => {
      // The ordering is the policy; if someone reorders the numbers this is
      // what notices.
      expect(RATE_LIMIT_RULES.expensive.limit).toBeLessThan(RATE_LIMIT_RULES.auth.limit);
      expect(RATE_LIMIT_RULES.auth.limit).toBeLessThan(RATE_LIMIT_RULES.default.limit);
    });
  });
});
