import * as Linking from "expo-linking";
import { api, timeZone, type ApiResult } from "./api";
import { getWithTimeZone } from "./learner";
import { checkoutFailureOf, isSafeRedirect, shouldResumeWaiting, type AwaitingPayment, type Checkout, type CheckoutFailure, type Coach, type MyPlan, type PlanTier, type PremiumPlans } from "./premiumRules";

/**
 * MOB-19 — Premium and the AI Coach on the app (the website's PREM-01 client). The server decides the plan, the
 * price and every cap; a request never carries a user id or an amount.
 */

export const getPlans = (): Promise<ApiResult<PremiumPlans>> => api<PremiumPlans>("/premium/plans");
export const getMyPlan = (): Promise<ApiResult<MyPlan>> => api<MyPlan>("/premium/me");

export const getCoach = (): Promise<ApiResult<Coach>> => getWithTimeZone<Coach>("/learner/coach");
export async function requestCoach(): Promise<ApiResult<Coach>> {
  const zone = timeZone();
  const first = await api<Coach>("/learner/coach", { body: { tz: zone }, timeoutMs: 120_000 });
  // A time zone the server does not know answers 400 (VALIDATION_FAILED): ask once more in UTC, as the GETs do.
  if (first.ok || zone === "UTC" || first.failure.kind !== "http" || first.failure.status !== 400) return first;
  return api<Coach>("/learner/coach", { body: { tz: "UTC" }, timeoutMs: 120_000 });
}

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

let awaiting: AwaitingPayment | null = null;

/** Remembered while the app lives, so coming back to the Premium screen (or the app) picks the wait up again. */
export const markAwaitingPayment = (before: PlanBefore, accountId: string | null): void => {
  awaiting = { before, accountId, expiresAt: null, settled: false };
};
/** The whole remembered payment, to put back when a new checkout fails. */
export const getAwaitingEntry = (): AwaitingPayment | null => awaiting;
export const restoreAwaitingPayment = (previous: AwaitingPayment | null): void => {
  awaiting = previous;
};
/** A payment started by another account (the app was signed out and in again) is forgotten. */
export const dropAwaitingForOtherAccount = (accountId: string | null): void => {
  if (awaiting && awaiting.accountId !== null && awaiting.accountId !== accountId) awaiting = null;
};
/** The checkout answered: the link works until `expiresAt` (ISO). */
export const setAwaitingExpiry = (expiresAtIso: string): void => {
  const time = Date.parse(expiresAtIso);
  if (awaiting && Number.isFinite(time)) awaiting = { ...awaiting, expiresAt: time };
};
export const clearAwaitingPayment = (): void => {
  awaiting = null;
};
/** The wait ran its whole window: keep what to compare against, but do not wait again unprompted. */
export const settleAwaitingPayment = (): void => {
  if (awaiting) awaiting = { ...awaiting, settled: true };
};
/** The learner asked to check again. */
export const reopenAwaitingPayment = (): void => {
  if (awaiting) awaiting = { ...awaiting, settled: false };
};
/** The plan to compare against when deciding whether Premium came on. */
export const getAwaitingPayment = (): PlanBefore | null => awaiting?.before ?? null;
/** A wait that ran its window was shown as "late"; a later visit shows that notice again with the re-check button. */
export const isAwaitingSettled = (): boolean => awaiting?.settled === true;
/** True when a new wait should start now; also forgets a payment whose link expired unpaid long ago. */
export function resumableAwaitingPayment(): boolean {
  const now = Date.now();
  if (shouldResumeWaiting(awaiting, now)) return true;
  if (awaiting && !awaiting.settled) awaiting = null;
  return false;
}
