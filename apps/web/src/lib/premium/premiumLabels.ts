// Pure Vietnamese wording for Premium (PREM-01): no React, so scripts/verify-premium.ts can run it.
// Every number comes from the API (the caps tables and the price); nothing is hard-coded here except the words.

import type { AiFeature, CapsTable, MyPlan, PlanTier } from "../api/premiumClient";

/** 10000 -> "10.000đ" (a fixed format: the same on the server and in the browser). */
export const formatPrice = (amountVnd: number): string => `${Math.round(amountVnd).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}đ`;

/** "2027-01-10T..." -> "10/01/2027", in Vietnam time. */
export function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")}`;
}

export function planStatusLine(plan: Pick<MyPlan, "tier" | "premiumUntil"> | null): string {
  if (!plan) return "";
  if (plan.tier === "STAFF") return "Nhân viên – đã gồm Premium";
  if (plan.tier === "PREMIUM" && plan.premiumUntil) return `Premium · hết hạn ${formatDate(plan.premiumUntil)}`;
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

export type ComparisonRow = { feature: AiFeature; label: string; free: string; premium: string };

const amount = (value: number, unit: string): string => (value === 0 ? "Không có" : `${value} ${unit}/ngày`);

/** The comparison table, every cell from the API's numbers. */
export function comparisonRows(caps: { free: CapsTable; premium: CapsTable }): ComparisonRow[] {
  return ORDER.map((feature) => ({ feature, label: FEATURE_LABELS[feature].name, free: amount(caps.free[feature], FEATURE_LABELS[feature].unit), premium: amount(caps.premium[feature], FEATURE_LABELS[feature].unit) }));
}

export const upgradeLabel = (priceVnd: number, days: number): string => `Nâng cấp Premium – ${formatPrice(priceVnd)}/${days} ngày`;

/**
 * What to say when a daily cap is reached. The upgrade call-to-action exists for a FREE learner only: a Premium
 * learner or a staff member gets the plain "come back tomorrow" and nothing to buy.
 */
export function limitMessage(feature: AiFeature, tier: PlanTier, caps: { free: CapsTable; premium: CapsTable }, price: { priceVnd: number; days: number }): { text: string; cta: string | null } {
  const name = FEATURE_LABELS[feature];
  if (tier !== "FREE") return { text: `Bạn đã dùng hết ${caps.premium[feature]} ${name.unit} hôm nay. Hãy quay lại vào ngày mai nhé.`, cta: null };
  return {
    text: `Gói Miễn phí có ${caps.free[feature]} ${name.unit}/ngày cho tính năng này. Premium có ${caps.premium[feature]} ${name.unit}/ngày.`,
    cta: upgradeLabel(price.priceVnd, price.days),
  };
}

export type ReturnState = "cancelled" | "confirming" | "none";

/**
 * What the address says when payOS sends the browser back to /premium. It can only say "cancelled" or "we are waiting
 * for confirmation": the query is not proof of payment, so it NEVER says Premium is active. Only the server's plan does.
 */
export function returnState(query: Record<string, string | string[] | undefined> | URLSearchParams): ReturnState {
  const read = (key: string): string | undefined => {
    const value = query instanceof URLSearchParams ? (query.get(key) ?? undefined) : query[key];
    return Array.isArray(value) ? value[0] : value;
  };
  if (read("cancel") === "true" || (read("status") ?? "").toUpperCase() === "CANCELLED") return "cancelled";
  if (read("orderCode") || read("status") || read("code") || read("id")) return "confirming";
  return "none";
}

export const COACH_FAILURE_TEXT = {
  not_authenticated: "Hãy đăng nhập để nhận nhận xét từ AI Coach.",
  premium_required: "AI Coach là tính năng của Premium.",
  daily_limit: "Hôm nay bạn đã nhận đủ nhận xét. Hãy quay lại vào ngày mai nhé.",
  ai_unavailable: "AI Coach tạm thời chưa hoạt động.",
  busy: "AI Coach đang bận. Bạn thử lại sau ít phút nhé.",
  in_progress: "Đang tạo nhận xét, vui lòng đợi vài giây…",
  no_goal: "Hãy đặt mục tiêu band trước để AI Coach có cái để bám theo.",
  failed: "AI Coach chưa viết được nhận xét lần này. Bạn thử lại sau nhé.",
  network: "Không kết nối được. Kiểm tra mạng rồi thử lại.",
} as const;
