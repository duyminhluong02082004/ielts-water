// MOB-19 — the pure wording and rules behind Premium and the AI daily caps on the app (ported from
// apps/web/src/lib/premium/premiumLabels.ts). No React, no React Native, and only `import type` from other files,
// so scripts/verify-learner.mts can run it with Node's type stripping. Every number comes from the API's caps tables
// and price; nothing is hard-coded here except the words.

import type { ApiFailure } from "./api";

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
export type CheckoutFailure = "included" | "max_ahead" | "too_many" | "unavailable" | "network" | "unexpected";

export type CoachNote = { headline: string; points: string[]; focusSkill: "READING" | "LISTENING" | "WRITING" | "SPEAKING" | "GENERAL"; generatedAt: string };
export type Coach = { status: "LOCKED" | "NO_GOAL" | "NOT_GENERATED" | "READY"; note: CoachNote | null; remainingToday: number; aiAvailable: boolean };

// ---- formatting --------------------------------------------------------------------------------------------------

/** 10000 -> "10.000đ" (a fixed format: the same everywhere). */
export const formatPrice = (amountVnd: number): string => `${Math.round(amountVnd).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}đ`;

/** "2027-01-10T..." -> "10/01/2027", in Vietnam time. */
export function formatVnDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(date);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return `${get("day")}/${get("month")}/${get("year")}`;
  } catch {
    // No Intl time-zone data: Vietnam is UTC+7 all year.
    const shifted = new Date(date.getTime() + 7 * 3_600_000);
    return `${String(shifted.getUTCDate()).padStart(2, "0")}/${String(shifted.getUTCMonth() + 1).padStart(2, "0")}/${shifted.getUTCFullYear()}`;
  }
}

export function planStatusLine(plan: Pick<MyPlan, "tier" | "premiumUntil"> | null): string {
  if (!plan) return "";
  if (plan.tier === "STAFF") return "Nhân viên – đã gồm Premium";
  if (plan.tier === "PREMIUM" && plan.premiumUntil) return `Premium · hết hạn ${formatVnDate(plan.premiumUntil)}`;
  return "Gói Miễn phí";
}

export const TIER_NAMES: Record<PlanTier, string> = { FREE: "Miễn phí", PREMIUM: "Premium", STAFF: "Nhân viên" };

export const FEATURE_LABELS: Record<AiFeature, { name: string; unit: string }> = {
  READING_EXPLANATION: { name: "Giải thích đáp án Reading bằng AI", unit: "lượt" },
  LISTENING_EXPLANATION: { name: "Giải thích đáp án Listening bằng AI", unit: "lượt" },
  TUTOR_MESSAGE: { name: "Hỏi gia sư AI", unit: "tin nhắn" },
  WRITING_ASSESSMENT: { name: "Chấm bài Writing bằng AI", unit: "bài" },
  SPEAKING_ASSESSMENT: { name: "Chấm bài Speaking bằng AI", unit: "bài" },
  PARAPHRASE_MAP: { name: "Bản đồ diễn đạt lại (Reading)", unit: "lượt" },
  SENTENCE_UPGRADE: { name: "Nâng band từng câu Writing", unit: "câu" },
  EXAMINER_FOLLOW_UP: { name: "Giám khảo AI hỏi tiếp khi luyện Speaking", unit: "câu" },
  AI_COACH: { name: "AI Coach: nhận xét tuần của bạn", unit: "lần" },
};

const ORDER: AiFeature[] = ["READING_EXPLANATION", "LISTENING_EXPLANATION", "TUTOR_MESSAGE", "WRITING_ASSESSMENT", "SPEAKING_ASSESSMENT", "PARAPHRASE_MAP", "SENTENCE_UPGRADE", "EXAMINER_FOLLOW_UP", "AI_COACH"];

export type CapsRow = { feature: AiFeature; label: string; free: string; premium: string };

const amount = (value: number, unit: string): string => (value === 0 ? "Không có" : `${value} ${unit}/ngày`);

/** The comparison table, every cell from the API's numbers. */
export function comparisonRows(caps: { free: CapsTable; premium: CapsTable }): CapsRow[] {
  return ORDER.map((feature) => ({ feature, label: FEATURE_LABELS[feature].name, free: amount(caps.free[feature], FEATURE_LABELS[feature].unit), premium: amount(caps.premium[feature], FEATURE_LABELS[feature].unit) }));
}

// ---- the daily AI cap --------------------------------------------------------------------------------------------

/** What a 429 AI_DAILY_LIMIT says (apps/api premium/entitlement.rules.ts). Every field is read defensively. */
export type AiLimit = { feature: AiFeature | null; limit: number | null; tier: PlanTier | null; upgradable: boolean };

const isFeature = (value: unknown): value is AiFeature => typeof value === "string" && value in FEATURE_LABELS;
const isTier = (value: unknown): value is PlanTier => value === "FREE" || value === "PREMIUM" || value === "STAFF";

/**
 * The daily cap behind a failed AI request, or null. Only HTTP 429 with the code AI_DAILY_LIMIT is the cap:
 * any other 429 is a rate limit or something else and is NOT "you have used your quota".
 */
export function aiLimitOf(failure: ApiFailure): AiLimit | null {
  if (failure.kind !== "http" || failure.status !== 429 || failure.code !== "AI_DAILY_LIMIT") return null;
  const details = failure.details ?? {};
  return {
    feature: isFeature(details.feature) ? details.feature : null,
    limit: typeof details.limit === "number" && Number.isFinite(details.limit) ? details.limit : null,
    tier: isTier(details.tier) ? details.tier : null,
    upgradable: details.upgradable === true,
  };
}

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** The line shown when a daily cap is reached; the premium cap (from GET /premium/plans) is added for a Free learner when known. */
export function aiLimitText(limit: AiLimit, premiumCap: number | null = null): string {
  const label = limit.feature ? FEATURE_LABELS[limit.feature] : null;
  if (!label || limit.limit === null) return "Hôm nay bạn đã dùng hết lượt AI. Hãy quay lại vào ngày mai nhé.";
  if (limit.upgradable) {
    const upsell = premiumCap !== null && premiumCap > limit.limit ? ` Nâng cấp Premium để có ${premiumCap} ${label.unit} mỗi ngày.` : " Nâng cấp Premium để có thêm lượt mỗi ngày.";
    return `Bạn đã dùng hết ${limit.limit} ${label.unit} miễn phí hôm nay cho ${lowerFirst(label.name)}.${upsell}`;
  }
  return `Bạn đã dùng hết ${limit.limit} ${label.unit} hôm nay. Hãy quay lại vào ngày mai nhé.`;
}

export const RATE_LIMITED_TEXT = "Bạn thao tác hơi nhanh. Đợi vài giây rồi thử lại nhé.";
export const TOO_MANY_TEXT = "Hệ thống đang bận. Hãy thử lại sau ít phút.";

/** True for a 429 that the API calls RATE_LIMITED (too many requests, NOT the daily cap). */
export const isRateLimited = (failure: ApiFailure): boolean => failure.kind === "http" && failure.status === 429 && failure.code === "RATE_LIMITED";

/** The text for a 429 that is not the daily cap (a rate limit, or an unknown code); null for anything else. */
export function otherLimitText(failure: ApiFailure): string | null {
  if (failure.kind !== "http" || failure.status !== 429 || failure.code === "AI_DAILY_LIMIT") return null;
  return isRateLimited(failure) ? RATE_LIMITED_TEXT : TOO_MANY_TEXT;
}

// ---- buying Premium ----------------------------------------------------------------------------------------------

/** Only a payOS (https) address is ever opened. */
export function isSafeRedirect(url: unknown): url is string {
  return typeof url === "string" && /^https:\/\/[^\s/]+/i.test(url);
}

/**
 * Premium counts as switched on only when the server's own plan says so: for someone who was not Premium, the tier;
 * for a renewal, an expiry later than the one they had before paying.
 */
export function premiumActivated(before: { tier: PlanTier; until: string | null } | null, plan: Pick<MyPlan, "tier" | "premiumUntil">): boolean {
  if (plan.tier !== "PREMIUM") return false;
  // Without a baseline nothing can be said: a renewing Premium learner already has the tier, so never read null as "activated".
  if (!before) return false;
  if (before.tier !== "PREMIUM") return true;
  return (plan.premiumUntil ?? "") > (before.until ?? "");
}

export const CHECKOUT_FAILURE_TEXT: Record<CheckoutFailure, string> = {
  unavailable: "Thanh toán chưa sẵn sàng. Bạn thử lại sau nhé.",
  included: "Tài khoản của bạn đã gồm Premium, không cần mua thêm.",
  max_ahead: "Premium của bạn đã kéo dài hơn một năm. Hãy quay lại gia hạn khi gần hết hạn nhé.",
  too_many: "Bạn đã mở quá nhiều liên kết thanh toán. Thử lại sau ít phút nhé.",
  network: "Không kết nối được. Kiểm tra mạng rồi thử lại.",
  unexpected: "Chưa mở được trang thanh toán. Bạn thử lại sau nhé.",
};

/** Why a checkout request failed, from the API's code (PREMIUM_INCLUDED, PREMIUM_MAX_AHEAD, CHECKOUT_LIMIT, PAYMENTS_UNAVAILABLE). */
export function checkoutFailureOf(failure: ApiFailure): CheckoutFailure {
  if (failure.kind === "network") return "network";
  if (failure.code === "PREMIUM_INCLUDED") return "included";
  if (failure.code === "PREMIUM_MAX_AHEAD") return "max_ahead";
  if (failure.code === "CHECKOUT_LIMIT" || failure.status === 429) return "too_many";
  if (failure.code === "PAYMENTS_UNAVAILABLE" || failure.status === 503) return "unavailable";
  return "unexpected";
}

// ---- AI Coach ----------------------------------------------------------------------------------------------------

export type CoachFailure = "premium_required" | "daily_limit" | "ai_unavailable" | "busy" | "in_progress" | "no_goal" | "failed" | "network";

export const COACH_FAILURE_TEXT: Record<CoachFailure, string> = {
  premium_required: "AI Coach là tính năng của Premium.",
  daily_limit: "Hôm nay bạn đã nhận đủ nhận xét. Hãy quay lại vào ngày mai nhé.",
  ai_unavailable: "AI Coach tạm thời chưa hoạt động.",
  busy: "AI Coach đang bận. Bạn thử lại sau ít phút nhé.",
  in_progress: "Đang tạo nhận xét, vui lòng đợi vài giây…",
  no_goal: "Hãy đặt mục tiêu band trước để AI Coach có cái để bám theo.",
  failed: "AI Coach chưa viết được nhận xét lần này. Bạn thử lại sau nhé.",
  network: "Không kết nối được. Kiểm tra mạng rồi thử lại.",
};

/** The API's coach codes: PREMIUM_REQUIRED, AI_DAILY_LIMIT, AI_NOT_CONFIGURED, AI_BUSY, COACH_IN_PROGRESS, NO_GOAL. */
export function coachFailureOf(failure: ApiFailure): CoachFailure {
  if (failure.kind === "network") return "network";
  switch (failure.code) {
    case "PREMIUM_REQUIRED":
      return "premium_required";
    case "AI_DAILY_LIMIT":
      return "daily_limit";
    case "AI_NOT_CONFIGURED":
      return "ai_unavailable";
    case "AI_BUSY":
      return "busy";
    case "COACH_IN_PROGRESS":
      return "in_progress";
    case "NO_GOAL":
      return "no_goal";
    default:
      return "failed";
  }
}

export const COACH_DISCLAIMER = "Do AI tạo – chỉ mang tính tham khảo. Các mức band chỉ là ước tính từ bài luyện của bạn, không phải điểm chính thức.";

/** What a Free learner sees: clearly an example, never their own data. */
export const COACH_SAMPLE = {
  headline: "Tuần này bạn tiến bộ đều",
  points: ["Bạn đã hoàn thành hơn một nửa kế hoạch tuần, giữ nhịp này nhé.", "Dạng True/False/Not Given vẫn là điểm yếu: hãy luyện thêm một bài trước cuối tuần.", "Nghe lại các phần Listening bạn sai nhiều nhất để củng cố."],
};

// ---- waiting for a payment ---------------------------------------------------------------------------------------

/** A payment the app sent the learner off to make, and whether the wait for it has been given up on. */
export type AwaitingPayment = {
  before: { tier: PlanTier; until: string | null };
  /** Whose payment it is: a different signed-in account never inherits it. */
  accountId: string | null;
  /** When the payOS link stops working (epoch ms); null until the checkout answered. */
  expiresAt: number | null;
  /** The wait ran its whole window once (the "late" text was shown): do not start another one on its own. */
  settled: boolean;
};

/** A paid link can still be confirmed a little after it expires (the webhook may be late). */
export const AWAITING_GRACE_MS = 10 * 60_000;

/**
 * Whether opening the Premium screen (or coming back to the app) should start a new wait. Not for a wait that already
 * ran its window, nor for a link that expired unpaid long ago: otherwise every visit would wait a minute for nothing.
 */
export function shouldResumeWaiting(awaiting: AwaitingPayment | null, nowMs: number): boolean {
  if (!awaiting || awaiting.settled) return false;
  if (awaiting.expiresAt !== null && nowMs > awaiting.expiresAt + AWAITING_GRACE_MS) return false;
  return true;
}

/**
 * After the plan was read again (opening the screen, pull to refresh, coming back to the app): is there a remembered
 * payment of THIS account that the server now shows as done? True also for a payment whose wait already ran out ("late"):
 * a bank transfer can take longer than the minute the app waits. A missing baseline or another account's payment never counts.
 */
export function activationAfterLoad(awaiting: AwaitingPayment | null, plan: Pick<MyPlan, "tier" | "premiumUntil">, accountId: string | null): boolean {
  if (!awaiting) return false;
  if (awaiting.accountId !== null && awaiting.accountId !== accountId) return false;
  return premiumActivated(awaiting.before, plan);
}
