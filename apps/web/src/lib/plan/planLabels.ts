// Pure wording for the weekly plan card (PLAN-02): no React, so scripts/verify-plan.ts can run it.
// Every band and hour figure is an estimate and says so.

import type { PlanItem, PlanSkill, StudyPlan } from "../api/planClient";
import { formatBand, gapToTarget, percent, questionTypeLabel } from "../placement/placementLabels";

export const SKILL_NAMES: Record<PlanSkill, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };

/** "2026-12-07" -> "07/12" */
function dayMonth(isoDay: string): string {
  const [, month, day] = isoDay.split("-");
  return `${day}/${month}`;
}

/** "Tuần 07/12 – 13/12" */
export function weekLabel(weekStart: string, weekEnd: string): string {
  return `Tuần ${dayMonth(weekStart)} – ${dayMonth(weekEnd)}`;
}

/** 45 -> "~45 phút", 90 -> "~1 giờ 30 phút", 360 -> "~6 giờ". Always an estimate. */
export function minutesLabel(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  if (rounded < 60) return `~${rounded} phút`;
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return rest ? `~${hours} giờ ${rest} phút` : `~${hours} giờ`;
}

export function itemTitle(item: Pick<PlanItem, "kind" | "skill" | "questionType">): string {
  switch (item.kind) {
    case "PLACEMENT":
      return "Làm bài kiểm tra đầu vào";
    case "FULL_TEST":
      return "Làm trọn một bài Reading (3 passage, 60 phút)";
    case "QUESTION_TYPE":
      return `Luyện dạng ${questionTypeLabel(item.questionType ?? "")}${item.skill ? ` (${SKILL_NAMES[item.skill]})` : ""}`;
    case "SKILL":
      return `Luyện ${item.skill ? SKILL_NAMES[item.skill] : "tổng hợp"}`;
  }
}

/** Why this item is in the plan, in one friendly sentence. */
export function itemReason(item: Pick<PlanItem, "kind" | "source" | "evidence" | "skill">): string {
  switch (item.kind) {
    case "PLACEMENT":
      return "Cần một điểm xuất phát để kế hoạch sát với trình độ của bạn.";
    case "FULL_TEST":
      return "Kỳ thi đã gần: làm trọn một bài để quen nhịp 60 phút.";
    case "QUESTION_TYPE": {
      if (!item.evidence) return "Dạng này đang là điểm yếu của bạn.";
      const { correct, answered } = item.evidence;
      return item.source === "PLACEMENT"
        ? `Trong bài kiểm tra đầu vào, bạn đúng ${correct}/${answered} câu dạng này (${percent(correct, answered)}%).`
        : `Gần đây bạn đúng ${correct}/${answered} câu dạng này (${percent(correct, answered)}%).`;
    }
    case "SKILL":
      return item.skill === "WRITING" || item.skill === "SPEAKING" ? "Giữ nhịp luyện đều để không bỏ quên kỹ năng này." : "Luyện đều để giữ và nâng trình độ.";
  }
}

/** "1/3 lượt", or "Hoàn thành" once the target is met. */
export function progressText(item: Pick<PlanItem, "done" | "target" | "completed" | "kind">): string {
  if (item.completed) return "Hoàn thành";
  const unit = item.kind === "PLACEMENT" || item.kind === "FULL_TEST" ? "lần" : "lượt";
  return `${Math.min(item.done, item.target)}/${item.target} ${unit}`;
}

export function progressPercent(item: Pick<PlanItem, "done" | "target">): number {
  return item.target > 0 ? Math.min(100, Math.round((item.done / item.target) * 100)) : 0;
}

export function ctaLabel(item: Pick<PlanItem, "kind" | "completed">): string {
  if (item.completed) return "Luyện thêm";
  if (item.kind === "QUESTION_TYPE") return "Luyện dạng này";
  return "Bắt đầu";
}

/** The sentence about where the learner stands against their goal. */
export function gapLine(plan: Pick<StudyPlan, "goal" | "baseline" | "gapToGoal">): string | null {
  if (!plan.goal || !plan.baseline) return null;
  const gap = plan.gapToGoal ?? gapToTarget(plan.goal.targetBand, plan.baseline.overallBand);
  const current = `Trình độ đầu vào ước tính ${formatBand(plan.baseline.overallBand)}, mục tiêu ${formatBand(plan.goal.targetBand)}`;
  if (gap > 0) return `${current}: còn cách khoảng ${formatBand(gap)} band (ước tính).`;
  return `${current}: bạn đã chạm mục tiêu (ước tính).`;
}

/** What the pace means for this learner's weekly hours. */
export function paceNote(plan: Pick<StudyPlan, "goal" | "pace">): string | null {
  const { goal, pace } = plan;
  if (!goal || !pace) return null;
  switch (pace.phase) {
    case "NO_BASELINE":
      return "Làm bài kiểm tra đầu vào để biết bạn đang ở đâu so với mục tiêu.";
    case "MAINTAIN":
      return "Trình độ ước tính của bạn đã chạm mục tiêu. Kế hoạch này giúp bạn giữ phong độ ở cả 4 kỹ năng.";
    case "BUILD":
    case "SPRINT": {
      const lead = pace.phase === "SPRINT" && pace.weeksLeft !== null ? `Giai đoạn nước rút, còn khoảng ${pace.weeksLeft} tuần. ` : "";
      if (pace.suggestedWeeklyHours === null) return `${lead}Chưa có ngày thi nên kế hoạch xây dần đều mỗi tuần.`;
      return pace.enoughTime
        ? `${lead}Với ${goal.weeklyHours} giờ/tuần, bạn đang đi đúng nhịp để kịp mục tiêu (ước tính cần khoảng ${pace.suggestedWeeklyHours} giờ/tuần).`
        : `${lead}Để kịp mục tiêu trước kỳ thi, ước tính bạn cần khoảng ${pace.suggestedWeeklyHours} giờ/tuần, còn bạn đang đặt ${goal.weeklyHours} giờ/tuần. Hãy cân nhắc học thêm giờ hoặc điều chỉnh mục tiêu.`;
    }
  }
}

/** The link under a weak-type row elsewhere ("Luyện dạng này"): where to practise one type. */
export function practiseTypeHref(skill: PlanSkill, questionType: string): string {
  const type = encodeURIComponent(questionType);
  return skill === "LISTENING" ? `/listening?type=${type}` : `/reading?type=${type}`;
}

// --- PLAN-04: target score per exercise and the week's milestone ---------------------

/** 0.675 -> 68. Rounded UP so "≥" is never understated. */
export const targetPercent = (accuracy: number): number => Math.ceil(accuracy * 100 - 1e-9);

/** "Cần đạt ≥ 68% mỗi bài (mốc band 6.0, ước tính)"; null for items without a target (Writing, Speaking, entry test). */
export function targetLine(item: Pick<PlanItem, "targetAccuracy" | "targetBand">): string | null {
  if (item.targetAccuracy == null || item.targetBand == null) return null;
  return `Cần đạt ≥ ${targetPercent(item.targetAccuracy)}% mỗi bài (mốc band ${formatBand(item.targetBand)}, ước tính)`;
}

/**
 * "Tốt nhất tuần này: 72% ✓ Đạt" or "Tốt nhất tuần này: 55% · Chưa đạt"; null when no attempt counted.
 * Rounded by outcome: UP when the target is met (like the target), DOWN when not, so the text never contradicts the verdict.
 * A question-type item shows the attempt's whole-test accuracy, so it says "(cả bài)".
 */
export function bestLine(item: Pick<PlanItem, "bestAccuracy" | "metTarget"> & { kind?: PlanItem["kind"] }): { text: string; met: boolean } | null {
  if (item.bestAccuracy == null || item.metTarget == null) return null;
  // Same rule as targetPercent when the target is met (so "58%" never sits beside a met "≥ 58%"), floor otherwise.
  const value = `${item.metTarget ? targetPercent(item.bestAccuracy) : Math.floor(item.bestAccuracy * 100 + 1e-9)}%`;
  const label = item.kind === "QUESTION_TYPE" ? "Tốt nhất tuần này (cả bài)" : "Tốt nhất tuần này";
  return item.metTarget ? { text: `${label}: ${value} ✓ Đạt`, met: true } : { text: `${label}: ${value} · Chưa đạt`, met: false };
}

/** Round a band UP to a half band, like the API (5.8 -> 6.0, 6.0 -> 6.0). */
export const ceilToHalfBand = (band: number): number => Math.ceil(band * 2 - 1e-9) / 2;

/** Writing/Speaking have no score to hit: "Mục tiêu tuần: band 6.0 (ước tính)" when there is a milestone or a goal. */
export function skillTargetLine(plan: Pick<StudyPlan, "goal" | "milestone">, item: Pick<PlanItem, "skill" | "kind">): string | null {
  if (item.kind !== "SKILL" || (item.skill !== "WRITING" && item.skill !== "SPEAKING")) return null;
  const band = plan.milestone ? ceilToHalfBand(plan.milestone.band) : (plan.goal?.targetBand ?? null);
  return band === null ? null : `Mục tiêu tuần: band ${formatBand(band)} (ước tính)`;
}

/** "Tuần 3/10 · mốc band ước tính 6.0"; null without a milestone path. */
export function milestoneLine(plan: Pick<StudyPlan, "milestone">): string | null {
  const milestone = plan.milestone;
  if (!milestone) return null;
  return `Tuần ${milestone.weekIndex}/${milestone.totalWeeks} · mốc band ước tính ${formatBand(ceilToHalfBand(milestone.band))}`;
}
