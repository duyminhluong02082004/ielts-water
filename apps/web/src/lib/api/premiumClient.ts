import { getApiBaseUrl } from "./apiConfig";
import { fetchWithTimeZone } from "./timeZoneRetry";

/**
 * Browser client for Premium (PREM-01): /api/v1/premium/* and the AI Coach at /api/v1/learner/coach.
 * The server decides the plan, the price and every cap; nothing here changes them. A request never carries a
 * user id or an amount.
 */

export type PlanTier = "FREE" | "PREMIUM" | "STAFF";
export type AiFeature =
  | "READING_EXPLANATION"
  | "LISTENING_EXPLANATION"
  | "TUTOR_MESSAGE"
  | "WRITING_ASSESSMENT"
  | "SPEAKING_ASSESSMENT"
  | "PARAPHRASE_MAP"
  | "SENTENCE_UPGRADE"
  | "EXAMINER_FOLLOW_UP"
  | "AI_COACH";
export type CapsTable = Record<AiFeature, number>;

export type PremiumPlans = {
  plan: { code: string; priceVnd: number; days: number };
  purchasable: boolean;
  caps: { free: CapsTable; premium: CapsTable };
};

export type MyPlan = {
  tier: PlanTier;
  premiumUntil: string | null;
  caps: CapsTable;
  canPurchase: boolean;
  pendingCheckout: { expiresAt: string } | null;
};

export type Checkout = { redirectUrl: string; amountVnd: number; days: number; expiresAt: string };

export type PremiumFailure = "not_authenticated" | "unavailable" | "included" | "max_ahead" | "too_many" | "network" | "unexpected";
export type PremiumResult<T> = { ok: true; data: T } | { ok: false; failure: PremiumFailure };

async function codeOf(response: Response): Promise<string | undefined> {
  try {
    return ((await response.json()) as { error?: { code?: string } }).error?.code;
  } catch {
    return undefined;
  }
}

async function readJson<T>(path: string, init?: RequestInit): Promise<PremiumResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { ...init, credentials: "include" });
  } catch {
    return { ok: false, failure: "network" };
  }
  if (response.ok) return { ok: true, data: (await response.json()) as T };
  if (response.status === 401) return { ok: false, failure: "not_authenticated" };
  const code = await codeOf(response);
  if (code === "PREMIUM_INCLUDED") return { ok: false, failure: "included" };
  if (code === "PREMIUM_MAX_AHEAD") return { ok: false, failure: "max_ahead" };
  if (code === "CHECKOUT_LIMIT" || response.status === 429) return { ok: false, failure: "too_many" };
  if (code === "PAYMENTS_UNAVAILABLE" || response.status === 503) return { ok: false, failure: "unavailable" };
  return { ok: false, failure: "unexpected" };
}

export const getPlans = (): Promise<PremiumResult<PremiumPlans>> => readJson("/premium/plans");
export const getMyPlan = (): Promise<PremiumResult<MyPlan>> => readJson("/premium/me");

/** Only a payOS (https) address is ever followed; anything else is refused as unexpected. */
export const isSafeRedirect = (url: unknown): url is string => {
  if (typeof url !== "string") return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
};

/** Opens a payment link and sends the browser there. `navigate` is only replaced in tests. */
export async function startCheckout(navigate: (url: string) => void = (url) => window.location.assign(url)): Promise<PremiumResult<Checkout>> {
  const result = await readJson<Checkout>("/premium/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  if (!result.ok) return result;
  if (!isSafeRedirect(result.data.redirectUrl)) return { ok: false, failure: "unexpected" };
  navigate(result.data.redirectUrl);
  return result;
}

// ---- AI Coach ----------------------------------------------------------------------

export type CoachNote = { headline: string; points: string[]; focusSkill: "READING" | "LISTENING" | "WRITING" | "SPEAKING" | "GENERAL"; generatedAt: string };
export type Coach = { status: "LOCKED" | "NO_GOAL" | "NOT_GENERATED" | "READY"; note: CoachNote | null; remainingToday: number; aiAvailable: boolean };
export type CoachFailure = "not_authenticated" | "premium_required" | "daily_limit" | "ai_unavailable" | "busy" | "in_progress" | "no_goal" | "failed" | "network";
export type CoachResult<T> = { ok: true; data: T } | { ok: false; failure: CoachFailure };

export async function getCoach(timeZone: string): Promise<CoachResult<Coach>> {
  let response: Response;
  try {
    response = await fetchWithTimeZone((tz) => `${getApiBaseUrl()}/api/v1/learner/coach?tz=${encodeURIComponent(tz)}`, timeZone);
  } catch {
    return { ok: false, failure: "network" };
  }
  if (response.ok) return { ok: true, data: (await response.json()) as Coach };
  return { ok: false, failure: response.status === 401 ? "not_authenticated" : "failed" };
}

export async function requestCoach(timeZone: string): Promise<CoachResult<Coach>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/learner/coach`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tz: timeZone }) });
  } catch {
    return { ok: false, failure: "network" };
  }
  if (response.ok) return { ok: true, data: (await response.json()) as Coach };
  if (response.status === 401) return { ok: false, failure: "not_authenticated" };
  const code = await codeOf(response);
  if (code === "PREMIUM_REQUIRED") return { ok: false, failure: "premium_required" };
  if (code === "AI_DAILY_LIMIT") return { ok: false, failure: "daily_limit" };
  if (code === "AI_NOT_CONFIGURED") return { ok: false, failure: "ai_unavailable" };
  if (code === "AI_BUSY") return { ok: false, failure: "busy" };
  if (code === "COACH_IN_PROGRESS") return { ok: false, failure: "in_progress" };
  if (code === "NO_GOAL") return { ok: false, failure: "no_goal" };
  return { ok: false, failure: "failed" };
}
