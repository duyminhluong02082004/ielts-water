import * as Linking from "expo-linking";
import { api, timeZone, type ApiResult } from "./api";
import { getWithTimeZone } from "./learner";
import { checkoutFailureOf, isSafeRedirect, type Checkout, type CheckoutFailure, type Coach, type MyPlan, type PlanTier, type PremiumPlans } from "./premiumRules";

/**
 * MOB-19 — Premium and the AI Coach on the app (the website's PREM-01 client). The server decides the plan, the
 * price and every cap; a request never carries a user id or an amount.
 */

export const getPlans = (): Promise<ApiResult<PremiumPlans>> => api<PremiumPlans>("/premium/plans");
export const getMyPlan = (): Promise<ApiResult<MyPlan>> => api<MyPlan>("/premium/me");

export const getCoach = (): Promise<ApiResult<Coach>> => getWithTimeZone<Coach>("/learner/coach");
export const requestCoach = (): Promise<ApiResult<Coach>> => api<Coach>("/learner/coach", { body: { tz: timeZone() }, timeoutMs: 120_000 });

export type CheckoutOutcome = { ok: true; data: Checkout } | { ok: false; failure: CheckoutFailure };

/**
 * Asks for a payOS payment link and opens it in the phone's browser (the session cookie is the app's, not the
 * browser's, so the payment page itself is anonymous; the plan is switched on by the server's webhook).
 */
export async function startCheckout(): Promise<CheckoutOutcome> {
  const result = await api<Checkout>("/premium/checkout", { body: {} });
  if (!result.ok) return { ok: false, failure: checkoutFailureOf(result.failure) };
  if (!isSafeRedirect(result.data?.redirectUrl)) return { ok: false, failure: "unexpected" };
  try {
    await Linking.openURL(result.data.redirectUrl);
  } catch {
    return { ok: false, failure: "unexpected" };
  }
  return { ok: true, data: result.data };
}

// ---- waiting for the webhook -------------------------------------------------------------------------------------

/** The plan the learner had when they left for the payment page: a renewal is confirmed by the expiry moving on. */
export type PlanBefore = { tier: PlanTier; until: string | null };

let awaiting: PlanBefore | null = null;

/** Remembered while the app lives, so coming back to the Premium screen (or the app) picks the wait up again. */
export const markAwaitingPayment = (before: PlanBefore): void => {
  awaiting = before;
};
export const clearAwaitingPayment = (): void => {
  awaiting = null;
};
export const getAwaitingPayment = (): PlanBefore | null => awaiting;
