// Pure wording and chart maths for band progress (PLAN-03): no React, so scripts/verify-band-progress.ts can run it.
// Every band, week and hour figure is an estimate and says "ước tính".

import type { BandEta, BandProgress, BandTrend } from "../api/bandProgressClient";
import type { PlacementResult } from "../api/placementClient";
import { formatBand } from "../placement/placementLabels";

/** The most a learner can sensibly study in a week; matches the API's MAX_SUGGESTED_WEEKLY_HOURS. */
export const MAX_WEEKLY_HOURS = 40;
export const DEFAULT_COOLDOWN_DAYS = 14;
/** Opens the goal editor on the entry-test page without starting a test. */
export const GOAL_EDIT_HREF = "/placement?goal=1";

export const CHART_NOTE = "Band được quy đổi theo bảng điểm IELTS và chỉ là ước tính. Bài luyện từng phần không được quy đổi thành band.";
export const RETAKE_CAVEAT = "Bài kiểm tra ngắn nên chênh lệch 0.5 band có thể chỉ là dao động.";

/** An instant as "dd/mm/yyyy" in `timeZone` (default: the browser's). */
export function formatDate(iso: string, timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")}`;
}

/** An instant as "dd/mm" for the chart axis. */
export function formatDayMonth(iso: string, timeZone?: string): string {
  return formatDate(iso, timeZone).slice(0, 5);
}

/** Axis label: "dd/mm", or "dd/mm/yy" when the chart spans more than about a year. */
export function formatAxisDate(iso: string, timeZone: string | undefined, withYear: boolean): string {
  const full = formatDate(iso, timeZone);
  return withYear ? `${full.slice(0, 6)}${full.slice(8)}` : full.slice(0, 5);
}

/** The chart is labelled with the year once its x-range is longer than this (a little over 12 months). */
export const AXIS_YEAR_SPAN_DAYS = 370;

/** "2027-08-06" -> "tháng 8/2027" */
export function monthYear(isoDay: string): string {
  const [year, month] = isoDay.split("-");
  return `tháng ${Number(month)}/${year}`;
}

/** +0.5 -> "+0.5", -0.5 -> "-0.5", 0 -> "0.0" */
export function formatDelta(delta: number): string {
  const rounded = Math.round(delta * 10) / 10;
  if (rounded > 0) return `+${rounded.toFixed(1)}`;
  if (rounded < 0) return `-${Math.abs(rounded).toFixed(1)}`;
  return "0.0";
}

// --- the card ---------------------------------------------------------------------

export type StateCopy = { text: string; cta: string; href: string };

/** The three "nothing to estimate yet" states; null for ESTIMATE (the card has numbers to show). */
export function stateCopy(status: BandProgress["status"]): StateCopy | null {
  switch (status) {
    case "NO_GOAL":
      return { text: "Đặt band mục tiêu để xem ước tính bạn cần bao lâu nữa.", cta: "Đặt mục tiêu", href: GOAL_EDIT_HREF };
    case "NO_BASELINE":
      return { text: "Làm bài kiểm tra đầu vào để có điểm xuất phát, rồi mình ước tính thời gian bạn cần để đạt mục tiêu.", cta: "Làm bài kiểm tra đầu vào", href: "/placement" };
    case "REACHED":
      return { text: "Bạn đã đạt mục tiêu (ước tính) — giữ phong độ hoặc nâng mục tiêu.", cta: "Nâng mục tiêu", href: GOAL_EDIT_HREF };
    case "ESTIMATE":
      return null;
  }
}

const hoursText = (hours: number) => `≈${Math.round(hours)} giờ học`;

/** "Ước tính còn khoảng 34 tuần (≈200 giờ học) để đạt 7.0 nếu học 6 giờ/tuần." */
export function etaLine(progress: Pick<BandProgress, "goal" | "eta">): string | null {
  const { goal, eta } = progress;
  if (!goal || !eta) return null;
  if (eta.beyondHorizon) {
    return `Với ${goal.weeklyHours} giờ/tuần, ước tính cần hơn 2 năm (${hoursText(eta.hoursNeeded)}) để đạt ${formatBand(goal.targetBand)}. Hãy cân nhắc học thêm giờ hoặc đặt mục tiêu gần hơn.`;
  }
  const when = eta.estimatedReachDate ? ` (khoảng ${monthYear(eta.estimatedReachDate)})` : "";
  return `Ước tính còn khoảng ${eta.weeksAtCurrentHours} tuần (${hoursText(eta.hoursNeeded)}) để đạt ${formatBand(goal.targetBand)} nếu học ${goal.weeklyHours} giờ/tuần${when}.`;
}

export type PaceAdvice = { tone: "ok" | "warn" | "info"; text: string; /** Where to fix it, for the "info" cases that need a goal edit. */ href?: string };

/** What the exam date means for the ETA. */
export function paceAdvice(progress: Pick<BandProgress, "goal" | "eta">): PaceAdvice | null {
  const { goal, eta } = progress;
  if (!goal || !eta) return null;
  if (eta.examPassed) return { tone: "info", text: "Ngày thi đã qua — cập nhật ngày thi mới để biết bạn có kịp không.", href: GOAL_EDIT_HREF };
  if (!goal.examDate || eta.weeksLeft === null) return { tone: "info", text: "Thêm ngày thi để biết có kịp không.", href: GOAL_EDIT_HREF };
  if (eta.onTrack) return { tone: "ok", text: `Kỳ thi còn ${eta.weeksLeft} tuần — bạn đang đi đúng nhịp (ước tính).` };
  if (eta.exceedsMaxHours || eta.suggestedWeeklyHours === null) {
    return { tone: "warn", text: `Kỳ thi còn ${eta.weeksLeft} tuần — để kịp, ước tính bạn cần hơn ${eta.maxWeeklyHours ?? MAX_WEEKLY_HOURS} giờ/tuần, rất khó thực hiện. Hãy cân nhắc dời ngày thi hoặc điều chỉnh mục tiêu.` };
  }
  return { tone: "warn", text: `Kỳ thi còn ${eta.weeksLeft} tuần — nên tăng lên khoảng ${eta.suggestedWeeklyHours} giờ/tuần (ước tính).` };
}

// --- PLAN-04: "if I follow the plan" -----------------------------------------------

export const PROJECTION_NOTE = "Ước tính theo quy ước khoảng 100 giờ học cho mỗi 0,5 band; không phải cam kết.";

export type ProjectionCopy = { tone: "ok" | "warn"; lines: string[]; note: string; /** True when a line already says the exam cannot be met even at the weekly-hours cap. */ hasCapWarning: boolean };

/** What the learner gets at the exam if they follow the planned weekly hours (and, separately, their real trend). Null without an exam date. */
export function projectionCopy(progress: Pick<BandProgress, "goal" | "projection"> & { eta?: Pick<BandEta, "exceedsMaxHours" | "maxWeeklyHours"> | null }): ProjectionCopy | null {
  const { goal, projection } = progress;
  if (!goal || !projection) return null;
  const date = formatIsoDay(projection.atExamDate);
  const lead = `Nếu học đúng kế hoạch ${goal.weeklyHours} giờ/tuần, đến ngày thi ${date} bạn`;
  const lines: string[] = [];
  let capWarning = false;
  if (projection.reachesTarget) {
    lines.push(`${lead} ước tính đạt mục tiêu ${formatBand(goal.targetBand)} ✓.`);
  } else {
    const extra = projection.hoursShortfallPerWeek;
    const overCap = progress.eta?.exceedsMaxHours === true;
    // Over the cap the real need is MORE than the cap, so "need X more hours" would wrongly imply the cap is enough.
    const more = !overCap && extra !== null && extra > 0 ? ` Cần thêm khoảng ${Math.round(extra)} giờ/tuần.` : "";
    lines.push(`${lead} ước tính đạt band ${formatBand(projection.byPlanBand)} — chưa tới mục tiêu ${formatBand(goal.targetBand)}.${more}`);
    if (overCap) {
      capWarning = true;
      const cap = progress.eta?.maxWeeklyHours ?? MAX_WEEKLY_HOURS;
      lines.push(`Kể cả học tối đa ${cap} giờ/tuần vẫn chưa kịp đến ngày thi — cân nhắc dời ngày thi hoặc điều chỉnh mục tiêu (ước tính).`);
    }
  }
  if (projection.byTrendBand !== null) lines.push(`Theo tốc độ tiến bộ thực tế của bạn: ước tính band ${formatBand(projection.byTrendBand)} vào ngày thi.`);
  return { tone: projection.reachesTarget ? "ok" : "warn", lines, note: PROJECTION_NOTE, hasCapWarning: capWarning };
}

/** "2027-03-20" -> "20/03/2027" */
export function formatIsoDay(isoDay: string): string {
  const [year, month, day] = isoDay.split("-");
  return `${day}/${month}/${year}`;
}

/** One line on where the sittings are heading; null with fewer than two sittings two weeks apart. */
export function trendLine(trend: BandTrend | null): string | null {
  if (!trend) return null;
  const basis = `${trend.sittings} lần kiểm tra trong ${Math.max(1, Math.round(trend.spanWeeks))} tuần`;
  switch (trend.direction) {
    case "UP": {
      const pace = `Xu hướng đi lên: khoảng ${formatDelta(trend.bandsPerMonth)} band/tháng (ước tính từ ${basis}).`;
      return trend.weeksToTarget === null ? pace : `${pace} Nếu giữ đà này, ước tính khoảng ${trend.weeksToTarget} tuần nữa chạm mục tiêu.`;
    }
    case "FLAT":
      return `Band ước tính gần như đứng yên (${basis}). Thử luyện đều hơn và tập trung vào các dạng câu bạn hay sai.`;
    case "DOWN":
      return `Band ước tính giảm nhẹ (${basis}). Bài kiểm tra ngắn nên có thể chỉ là dao động — hãy xem lại các dạng câu hay sai.`;
  }
}

export type RetakeCopy = { available: boolean; label: string };

/** The retake button: a link when available, a disabled note with the date when not. */
export function retakeLine(retake: { availableNow: boolean; nextAvailableAt: string | null }, timeZone?: string): RetakeCopy {
  if (retake.availableNow || !retake.nextAvailableAt) return { available: true, label: "Làm lại bài kiểm tra" };
  return { available: false, label: `Có thể làm lại từ ngày ${formatDate(retake.nextAvailableAt, timeZone)}` };
}

/** The message under the form when the server refuses a retake that is too soon. */
export function retakeTooSoonMessage(nextAvailableAt: string | undefined, timeZone?: string, cooldownDays: number = DEFAULT_COOLDOWN_DAYS): string {
  return nextAvailableAt
    ? `Bạn có thể làm lại bài kiểm tra sau ngày ${formatDate(nextAvailableAt, timeZone)} (${cooldownDays} ngày một lần).`
    : `Bạn có thể làm lại bài kiểm tra ${cooldownDays} ngày một lần. Hãy quay lại sau nhé.`;
}

// --- comparison with the previous result ------------------------------------------

export type ComparisonRow = { label: string; from: string; to: string; delta: string };

/** Reading, Listening and overall, from the previous result to the latest ("+0.5"). */
export function comparisonRows(previous: Pick<PlacementResult, "reading" | "listening" | "overallBand">, latest: Pick<PlacementResult, "reading" | "listening" | "overallBand">): ComparisonRow[] {
  const row = (label: string, from: number, to: number): ComparisonRow => ({ label, from: formatBand(from), to: formatBand(to), delta: formatDelta(to - from) });
  return [
    row("Reading", previous.reading.band, latest.reading.band),
    row("Listening", previous.listening.band, latest.listening.band),
    row("Tổng (ước tính)", previous.overallBand, latest.overallBand),
  ];
}

// --- chart maths -------------------------------------------------------------------

/** [max(0, min - 0.5), min(9, max(target, max) + 0.5)]; the target is always inside. */
export function yDomain(values: readonly number[], target: number | null): [number, number] {
  const all = target === null ? [...values] : [...values, target];
  if (all.length === 0) return [0, 9];
  const low = Math.max(0, Math.min(...all) - 0.5);
  const high = Math.min(9, Math.max(...all) + 0.5);
  return low < high ? [low, high] : [Math.max(0, high - 1), high];
}

/** Maps a timestamp to an x pixel by time (not by index); a single moment sits in the middle. */
export function xScale(times: readonly number[], left: number, right: number): (time: number) => number {
  const min = Math.min(...times);
  const max = Math.max(...times);
  if (!times.length || min === max) return () => (left + right) / 2;
  return (time) => left + ((time - min) / (max - min)) * (right - left);
}

/** "Mục tiêu 7.0" */
export const targetLabel = (target: number) => `Mục tiêu ${formatBand(target)}`;

/** The chart's text alternative: first and latest sitting and the goal. */
export function chartSummary(progress: Pick<BandProgress, "baseline" | "current" | "goal" | "points">, timeZone?: string): string {
  const { baseline, current, goal } = progress;
  const goalPart = goal ? `, mục tiêu ${formatBand(goal.targetBand)}` : "";
  if (!baseline || !current) {
    const tests = progress.points.length;
    return tests > 0 ? `Biểu đồ band ước tính: ${tests} bài cả đề (Reading hoặc Listening)${goalPart}. Chưa có bài kiểm tra đầu vào.` : "Chưa có điểm band nào.";
  }
  if (baseline.date === current.date) return `Biểu đồ band ước tính: ${formatBand(current.overallBand)} ngày ${formatDate(current.date, timeZone)}${goalPart}.`;
  return `Biểu đồ band ước tính: từ ${formatBand(baseline.overallBand)} ngày ${formatDate(baseline.date, timeZone)} đến ${formatBand(current.overallBand)} ngày ${formatDate(current.date, timeZone)}${goalPart}.`;
}
