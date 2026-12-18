// Pure wording for the daily accuracy card (PLAN-04): no React. Accuracy is a share of correct answers, never a band.

import type { DailyAccuracy } from "../api/bandProgressClient";

export const DAILY_EMPTY = "Làm bài Reading hoặc Listening để thấy tiến bộ theo ngày.";
export const DAILY_NOTE = "Đây là tỷ lệ câu đúng, không phải band. Vạch đứt là mức cần đạt mỗi bài của mốc tuần này (ước tính).";

/** 0.675 -> "68%" */
export const percentLabel = (value: number): string => `${Math.round(value * 100)}%`;

/** "2026-12-07" -> "07/12" */
export function formatDailyDay(isoDay: string): string {
  const [, month, day] = isoDay.split("-");
  return `${day}/${month}`;
}

/** "Mức cần đạt Reading ≥ 68%" (rounded up, like the plan card). */
export function dailyTargetLabel(skill: string, accuracy: number): string {
  return `Mức cần đạt ${skill} ≥ ${Math.ceil(accuracy * 100 - 1e-9)}%`;
}

export function dailyHasData(daily: readonly DailyAccuracy[]): boolean {
  return daily.some((entry) => entry.readingAttempts + entry.listeningAttempts > 0);
}

/** The chart's text alternative. */
export function dailySummary(daily: readonly DailyAccuracy[], target: { reading: number | null; listening: number | null }): string {
  const days = daily.filter((entry) => entry.readingAttempts + entry.listeningAttempts > 0).length;
  const goal = target.reading !== null ? `, mức cần đạt khoảng ${Math.ceil(target.reading * 100 - 1e-9)}% (Reading)` : "";
  return `Biểu đồ độ chính xác theo ngày trong ${daily.length} ngày gần nhất: ${days} ngày có bài${goal}.`;
}
