/**
 * PREM-01 — the one place where the Premium product and every AI daily cap are written down.
 * No service keeps its own cap number: it asks the EntitlementService, which reads this table.
 */

export const PREMIUM_PLAN = {
  code: "PREMIUM_30D",
  /** Demo price. Fixed on the server: the client never sends an amount. */
  priceVnd: 10_000,
  days: 30,
  /** How long a checkout link stays payable. */
  checkoutHoldMinutes: 15,
  /** A learner may stack renewals up to this far ahead of today. */
  maxDaysAhead: 365,
  /** Checkouts one learner may open per hour (a cheap guard against hammering payOS). */
  checkoutsPerHour: 5,
} as const;

export const AI_FEATURES = [
  "READING_EXPLANATION",
  "LISTENING_EXPLANATION",
  "TUTOR_MESSAGE",
  "WRITING_ASSESSMENT",
  "SPEAKING_ASSESSMENT",
  "PARAPHRASE_MAP",
  "SENTENCE_UPGRADE",
  "EXAMINER_FOLLOW_UP",
  "AI_COACH",
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export type Tier = "FREE" | "PREMIUM" | "STAFF";

/** Uses per rolling 24 hours. STAFF (admin, moderator, teacher) uses the PREMIUM column. */
export const AI_DAILY_CAPS: { FREE: Record<AiFeature, number>; PREMIUM: Record<AiFeature, number> } = {
  FREE: {
    READING_EXPLANATION: 5,
    LISTENING_EXPLANATION: 5,
    TUTOR_MESSAGE: 10,
    WRITING_ASSESSMENT: 1,
    SPEAKING_ASSESSMENT: 1,
    PARAPHRASE_MAP: 3,
    SENTENCE_UPGRADE: 5,
    EXAMINER_FOLLOW_UP: 6,
    AI_COACH: 0,
  },
  PREMIUM: {
    READING_EXPLANATION: 30,
    LISTENING_EXPLANATION: 30,
    TUTOR_MESSAGE: 40,
    WRITING_ASSESSMENT: 10,
    SPEAKING_ASSESSMENT: 10,
    PARAPHRASE_MAP: 40,
    SENTENCE_UPGRADE: 30,
    EXAMINER_FOLLOW_UP: 40,
    AI_COACH: 3,
  },
};

export const WINDOW_MS = 24 * 60 * 60 * 1000;
