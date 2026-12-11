import { HttpStatus } from "@nestjs/common";
import { AI_DAILY_CAPS, PREMIUM_PLAN, type AiFeature, type Tier } from "./premium.config";

/**
 * PREM-01 — who gets which caps, as pure rules (no database, no clock of its own).
 */

const STAFF_ROLES = new Set(["ADMIN", "MODERATOR", "TEACHER"]);

/**
 * STAFF (admin, moderator, teacher): Premium caps and the AI Coach for free, nothing to buy. A tutor account is a
 * learner, so it must buy. Expiry is computed here, per check: when the latest grant ends the learner is Free at once.
 */
export function tierOf(role: string | null | undefined, latestEndsAt: Date | null | undefined, now: Date): Tier {
  if (role && STAFF_ROLES.has(role)) return "STAFF";
  if (role === "LEARNER" && latestEndsAt && latestEndsAt.getTime() > now.getTime()) return "PREMIUM";
  return "FREE";
}

export const capFor = (tier: Tier, feature: AiFeature): number => AI_DAILY_CAPS[tier === "FREE" ? "FREE" : "PREMIUM"][feature];

/** A purchase continues from the current expiry (never from today when Premium is still running). */
export function extendPeriod(now: Date, latestEndsAt: Date | null | undefined, days: number): { startsAt: Date; endsAt: Date } {
  const startsAt = latestEndsAt && latestEndsAt.getTime() > now.getTime() ? latestEndsAt : now;
  return { startsAt, endsAt: new Date(startsAt.getTime() + days * 86_400_000) };
}

export type BuyVerdict = { ok: true } | { ok: false; code: "PREMIUM_INCLUDED" | "PREMIUM_MAX_AHEAD"; message: string };

export function canBuy(tier: Tier, now: Date, latestEndsAt: Date | null | undefined): BuyVerdict {
  if (tier === "STAFF") return { ok: false, code: "PREMIUM_INCLUDED", message: "Premium is already included in your account." };
  const { endsAt } = extendPeriod(now, latestEndsAt, PREMIUM_PLAN.days);
  if (endsAt.getTime() - now.getTime() > PREMIUM_PLAN.maxDaysAhead * 86_400_000) {
    return { ok: false, code: "PREMIUM_MAX_AHEAD", message: "Your Premium already runs far enough ahead." };
  }
  return { ok: true };
}

export type DailyLimitBody = {
  code: "AI_DAILY_LIMIT";
  message: string;
  details: { feature: AiFeature; limit: number; tier: Tier; upgradable: boolean; upgradeUrl: string | null };
};

/** The 429 body every cap site returns: the client reads details to offer an upgrade to Free learners only. */
export function dailyLimitError(feature: AiFeature, tier: Tier): { status: HttpStatus.TOO_MANY_REQUESTS; body: DailyLimitBody } {
  const limit = capFor(tier, feature);
  return {
    status: HttpStatus.TOO_MANY_REQUESTS,
    body: {
      code: "AI_DAILY_LIMIT",
      message: `You have used your ${limit} AI uses of this kind for the last 24 hours.`,
      details: { feature, limit, tier, upgradable: tier === "FREE", upgradeUrl: tier === "FREE" ? "/premium" : null },
    },
  };
}
