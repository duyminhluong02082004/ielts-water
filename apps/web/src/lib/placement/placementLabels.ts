// Pure helpers for the entry test pages (PLAN-01): wording, formatting and the
// few rules the UI needs. No React, so scripts/verify-placement.ts can run them.

export const TARGET_BAND_OPTIONS: number[] = Array.from({ length: 11 }, (_, index) => 4 + index * 0.5);

export const QUESTION_TYPE_LABELS: Record<string, string> = {
  TRUE_FALSE_NOT_GIVEN: "True / False / Not Given",
  YES_NO_NOT_GIVEN: "Yes / No / Not Given",
  MATCHING_HEADINGS: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  MATCHING_SENTENCE_ENDINGS: "Matching Sentence Endings",
  MATCHING: "Matching",
  MULTIPLE_CHOICE: "Multiple Choice",
  MULTIPLE_SELECTION: "Multiple Choice (chọn nhiều)",
  SENTENCE_COMPLETION: "Sentence Completion",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  FORM_COMPLETION: "Form Completion",
  NOTE_COMPLETION: "Note Completion",
  FLOW_CHART_COMPLETION: "Flow-chart Completion",
  DIAGRAM_LABELING: "Diagram Labelling",
  MAP_LABELLING: "Map Labelling",
  SHORT_ANSWER: "Short Answer",
};

export function questionTypeLabel(type: string): string {
  return QUESTION_TYPE_LABELS[type] ?? type.toLowerCase().replace(/_/g, " ");
}

/** 6 -> "6.0", 6.5 -> "6.5" */
export function formatBand(band: number): string {
  return band.toFixed(1);
}

/** "20:00", "04:07" */
export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

/** Seconds left until `deadlineMs`, never negative. */
export function secondsLeft(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}

/** How many answers in the map are non-blank. */
export function countAnswered(answers: Record<string, string>): number {
  return Object.values(answers).filter((value) => value.trim().length > 0).length;
}

/** An exam date given as YYYY-MM-DD, shown day first: "15/03/2027". */
export function formatExamDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

/** Whole days from `today` (YYYY-MM-DD) to the exam date; negative once past. */
export function daysUntil(isoDate: string, today: string): number {
  const toUtc = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((toUtc(isoDate) - toUtc(today)) / 86_400_000);
}

/** Today's date in the browser's time zone as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Band points still to cover to reach the target (halves); negative once above it. Mirrors the API's gapToTarget. */
export function gapToTarget(targetBand: number, currentBand: number): number {
  return Math.round((targetBand - currentBand) * 2) / 2;
}

/** The sentence under the result: where the learner stands against their goal. */
export function gapMessage(targetBand: number, overallBand: number): string {
  const gap = gapToTarget(targetBand, overallBand);
  if (gap > 0) return `Bạn đang cách mục tiêu ${formatBand(targetBand)} khoảng ${formatBand(gap)} band (ước tính).`;
  if (gap === 0) return `Mức ước tính hiện tại của bạn đã chạm mục tiêu ${formatBand(targetBand)}. Hãy giữ phong độ và luyện đủ cả 4 kỹ năng.`;
  return `Mức ước tính hiện tại của bạn đã vượt mục tiêu ${formatBand(targetBand)} khoảng ${formatBand(-gap)} band. Bạn có thể cân nhắc đặt mục tiêu cao hơn.`;
}

/** Accuracy as a whole percentage. */
export function percent(correct: number, total: number): number {
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}
