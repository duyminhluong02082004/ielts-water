// MOB-19 — the pure rules and wording behind the entry test, the weekly plan and band progress on the app
// (ported from apps/web/src/lib/placement, plan and progress). No React, no React Native, and only `import type`
// from other files, so scripts/verify-learner.mts can run it with Node's type stripping.
// Every band and hour figure is an estimate and says so.

import type { ApiFailure } from "./api";

// ---- API shapes (apps/api placement, study-plan) ----------------------------------------------------------------

export type Goal = { targetBand: number; examDate: string | null; weeklyHours: number; updatedAt: string };
export type GoalInput = { targetBand: number; examDate: string | null; weeklyHours: number };

export type PlacementReadingQuestion = {
  questionNumber: number;
  questionType: string;
  questionText: string;
  instruction: string;
  options: string[];
  answerHint: string | null;
};

export type PlacementListeningQuestion = {
  questionNumber: number;
  questionType: string;
  kind: "options" | "blank";
  prompt: string;
  options: { key: string; label: string }[];
};

export type PlacementTest = {
  reading: { title: string; timeLimitMinutes: number; paragraphs: { label: string; text: string }[]; questions: PlacementReadingQuestion[] };
  listening: {
    title: string;
    sectionNumber: number;
    audioUrl: string | null;
    script: { speaker?: string; text: string }[];
    questions: PlacementListeningQuestion[];
  };
  estimatedMinutes: number;
};

export type PlacementSection = {
  lessonSlug: string;
  correct: number;
  total: number;
  band: number;
  questions: { questionNumber: number; questionType: string; correct: boolean }[];
};

export type PlacementTypeRow = { skill: "READING" | "LISTENING"; questionType: string; correct: number; total: number };

export type PlacementResult = {
  id: string;
  takenAt: string;
  durationSeconds: number | null;
  reading: PlacementSection;
  listening: PlacementSection;
  overallBand: number;
  byType: PlacementTypeRow[];
};

/** May the learner sit the entry test again now; if not, from when (ISO instant). */
export type PlacementRetake = { availableNow: boolean; nextAvailableAt: string | null; cooldownDays?: number };

export type LearnerSummary = {
  goal: Goal | null;
  latestPlacement: PlacementResult | null;
  gapToGoal: number | null;
  placementRequired: boolean;
  placementRetake: PlacementRetake;
};

export type PlacementSubmission = { readingAnswers: Record<string, string>; listeningAnswers: Record<string, string>; durationSeconds?: number };

export type PlanSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type PlanPhase = "NO_BASELINE" | "BUILD" | "SPRINT" | "MAINTAIN";
export type PlanItemKind = "PLACEMENT" | "QUESTION_TYPE" | "SKILL" | "FULL_TEST";

export type PlanItem = {
  key: string;
  kind: PlanItemKind;
  skill: PlanSkill | null;
  questionType: string | null;
  source: "INSIGHTS" | "PLACEMENT" | "BALANCE";
  evidence: { correct: number; answered: number; accuracy: number } | null;
  target: number;
  done: number;
  completed: boolean;
  minutes: number;
  href: string;
  lessonTitle: string | null;
  sectionNumber?: number;
};

export type StudyPlan = {
  status: "READY" | "NO_GOAL";
  timeZone: string;
  weekStart: string;
  weekEnd: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: { source: "PLACEMENT"; overallBand: number; readingBand: number; listeningBand: number; takenAt: string } | null;
  gapToGoal: number | null;
  pace: { phase: PlanPhase; weeksLeft: number | null; suggestedWeeklyHours: number | null; enoughTime: boolean | null } | null;
  minutesPlanned: number;
  items: PlanItem[];
  completedItems: number;
  totalItems: number;
};

export type BandSnapshot = { date: string; overallBand: number; readingBand: number; listeningBand: number };

export type BandPoint =
  | { date: string; source: "PLACEMENT"; overallBand: number; readingBand: number; listeningBand: number }
  | { date: string; source: "FULL_TEST"; skill: "READING" | "LISTENING"; band: number; correct: number; total: number; title: string };

export type BandEta = {
  gap: number;
  hoursNeeded: number;
  weeksAtCurrentHours: number;
  beyondHorizon: boolean;
  estimatedReachDate: string | null;
  weeksLeft: number | null;
  examPassed: boolean;
  onTrack: boolean | null;
  suggestedWeeklyHours: number | null;
  exceedsMaxHours: boolean | null;
  maxWeeklyHours?: number;
};

export type BandTrend = { sittings: number; spanWeeks: number; direction: "UP" | "FLAT" | "DOWN"; bandsPerMonth: number; weeksToTarget: number | null };

export type BandProgress = {
  status: "NO_GOAL" | "NO_BASELINE" | "REACHED" | "ESTIMATE";
  timeZone: string;
  goal: { targetBand: number; examDate: string | null; weeklyHours: number } | null;
  baseline: BandSnapshot | null;
  current: BandSnapshot | null;
  points: BandPoint[];
  eta: BandEta | null;
  trend: BandTrend | null;
  retake: { availableNow: boolean; nextAvailableAt: string | null; cooldownDays: number };
};

// ---- the entry-test gate ----------------------------------------------------------------------------------------

/** First route segments a learner may open before the entry test is done (the test itself, account settings, sign-in). */
export const GATE_ALLOWED_SEGMENTS: readonly string[] = ["placement", "settings", "(auth)"];

/** True while a learner still owes the entry test. Staff are never held. */
export function isHeldAtPlacement(account: { role: string; placementRequired?: boolean }): boolean {
  return account.role === "LEARNER" && account.placementRequired === true;
}

/** True when the signed-in account must be sent to the entry test from the route with these segments. */
export function shouldRedirectToPlacement(account: { role: string; placementRequired?: boolean }, segments: readonly string[]): boolean {
  if (!isHeldAtPlacement(account)) return false;
  const first = segments[0];
  return first === undefined || !GATE_ALLOWED_SEGMENTS.includes(first);
}

// ---- the entry-test flow ----------------------------------------------------------------------------------------

export type FlowState = { hasResult: boolean; retakeAvailable: boolean };

/**
 * Where saving the goal leads. A goal editor opened on its own is edit-only: it always returns to the result.
 * Otherwise a learner with a result who cannot retake yet also returns to the result; everyone else goes on to the intro.
 */
export function stepAfterGoalSaved(state: FlowState & { editOnly?: boolean }): "intro" | "result" {
  if (state.hasResult && state.editOnly) return "result";
  return state.hasResult && !state.retakeAvailable ? "result" : "intro";
}

/** False for someone who already has a result and is inside the cooldown. */
export function canStartTest(state: FlowState): boolean {
  return !state.hasResult || state.retakeAvailable;
}

/** "?goal=1" opens the goal editor (for a learner with a result); "?retake=1" goes to the intro when a sitting is open. */
export function entryStep(state: FlowState & { hasGoal: boolean }, params: { goal: boolean; retake: boolean }): "goal" | "intro" | "result" {
  if (!state.hasResult) return "goal";
  if (params.goal) return "goal";
  if (params.retake && state.hasGoal && state.retakeAvailable) return "intro";
  return "result";
}

// ---- wording and numbers ----------------------------------------------------------------------------------------

export const TARGET_BAND_OPTIONS: number[] = Array.from({ length: 11 }, (_, index) => 4 + index * 0.5);
export const MAX_WEEKLY_HOURS = 40;
export const DEFAULT_COOLDOWN_DAYS = 14;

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

/** How many answers in the map are non-blank. */
export function countAnswered(answers: Record<string, string>): number {
  return Object.values(answers).filter((value) => value.trim().length > 0).length;
}

/** Accuracy as a whole percentage. */
export function percent(correct: number, total: number): number {
  return total > 0 ? Math.round((correct / total) * 100) : 0;
}

/** Band points still to cover to reach the target (halves); negative once above it. */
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

// ---- dates ------------------------------------------------------------------------------------------------------

/** Today in the device's time zone as YYYY-MM-DD. */
export function localToday(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** An exam date given as YYYY-MM-DD, shown day first: "15/03/2027". */
export function formatExamDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}/${month}/${year}`;
}

/** The text the exam-date field shows for a saved date ("" for none). */
export function examDateInputOf(isoDate: string | null | undefined): string {
  return isoDate ? formatExamDate(isoDate) : "";
}

/** Whole days from `today` (YYYY-MM-DD) to the exam date; negative once past. */
export function daysUntil(isoDate: string, today: string): number {
  const toUtc = (value: string) => {
    const [year, month, day] = value.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((toUtc(isoDate) - toUtc(today)) / 86_400_000);
}

/** Types "15032027" or "15/03/2027" in the date field: digits only, slashes added after day and month. */
export function maskDateInput(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** "dd/mm/yyyy" -> "YYYY-MM-DD"; null when it is not a real calendar date (31/02/2027 is not). */
export function parseExamDateInput(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (year < 1000 || check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/** An instant as "dd/mm/yyyy" in `timeZone` (default: the device's). */
export function formatDate(iso: string, timeZone?: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone }).formatToParts(date);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return `${get("day")}/${get("month")}/${get("year")}`;
  } catch {
    const day = String(date.getUTCDate()).padStart(2, "0");
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    return `${day}/${month}/${date.getUTCFullYear()}`;
  }
}

/** An instant as "dd/mm" for the chart axis. */
export function formatDayMonth(iso: string, timeZone?: string): string {
  return formatDate(iso, timeZone).slice(0, 5);
}

/** "2027-08-06" -> "tháng 8/2027" */
export function monthYear(isoDay: string): string {
  const [year, month] = isoDay.split("-");
  return `tháng ${Number(month)}/${year}`;
}

// ---- the goal form ----------------------------------------------------------------------------------------------

export type GoalFieldErrors = { targetBand?: string; examDate?: string; weeklyHours?: string };

export const GOAL_ERRORS = {
  targetBand: "Hãy chọn band mục tiêu.",
  weeklyHours: "Nhập số giờ từ 1 đến 40.",
  dateFormat: "Ngày thi chưa đúng dạng dd/mm/yyyy.",
  datePast: "Ngày thi không thể ở quá khứ.",
  dateFar: "Ngày thi chỉ được trong vòng 5 năm tới.",
} as const;

function plusYears(isoDay: string, years: number): string {
  const [year, month, day] = isoDay.split("-").map(Number);
  // 29/02 + n years may not exist; Date rolls it to 01/03, which is still inside the server's 5 x 366 day window.
  const date = new Date(Date.UTC(year + years, month - 1, day));
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/** The goal form's three fields as typed; checks them the way the server will. */
export function validateGoalInput(
  input: { targetBand: number | null; examDateText: string; weeklyHoursText: string },
  today: string = localToday(),
): { ok: true; value: GoalInput } | { ok: false; errors: GoalFieldErrors } {
  const errors: GoalFieldErrors = {};
  if (input.targetBand === null || !TARGET_BAND_OPTIONS.includes(input.targetBand)) errors.targetBand = GOAL_ERRORS.targetBand;

  const hoursText = input.weeklyHoursText.trim();
  const hours = hoursText === "" ? Number.NaN : Number(hoursText);
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_WEEKLY_HOURS) errors.weeklyHours = GOAL_ERRORS.weeklyHours;

  let examDate: string | null = null;
  const dateText = input.examDateText.trim();
  if (dateText !== "") {
    examDate = parseExamDateInput(dateText);
    if (examDate === null) errors.examDate = GOAL_ERRORS.dateFormat;
    else if (examDate < today) errors.examDate = GOAL_ERRORS.datePast;
    else if (examDate > plusYears(today, 5)) errors.examDate = GOAL_ERRORS.dateFar;
  }

  if (Object.keys(errors).length > 0 || input.targetBand === null) return { ok: false, errors };
  return { ok: true, value: { targetBand: input.targetBand, examDate, weeklyHours: hours } };
}

/** Field errors for a server VALIDATION_FAILED answer (the keys of details.fields). */
export function goalErrorsFromServer(fields: Record<string, string> | undefined): GoalFieldErrors {
  const errors: GoalFieldErrors = {};
  if (!fields) return errors;
  if (fields.targetBand) errors.targetBand = GOAL_ERRORS.targetBand;
  if (fields.weeklyHours) errors.weeklyHours = GOAL_ERRORS.weeklyHours;
  if (fields.examDate) errors.examDate = GOAL_ERRORS.dateFormat;
  return errors;
}

// ---- weekly plan wording ----------------------------------------------------------------------------------------

export const SKILL_NAMES: Record<PlanSkill, string> = { READING: "Reading", LISTENING: "Listening", WRITING: "Writing", SPEAKING: "Speaking" };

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

// ---- where a plan item or weak type leads on the app -------------------------------------------------------------

export type AppRoute =
  | { pathname: "/placement"; params?: { goal?: "1"; retake?: "1" } }
  | { pathname: "/reading" | "/listening" | "/writing" | "/speaking" | "/practice" }
  | { pathname: "/reading/[slug]"; params: { slug: string } }
  | { pathname: "/listening/[slug]"; params: { slug: string; section?: string } };

export const GOAL_EDIT_ROUTE: AppRoute = { pathname: "/placement", params: { goal: "1" } };
export const RETAKE_ROUTE: AppRoute = { pathname: "/placement", params: { retake: "1" } };

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * The plan's links are website paths ("/reading/x/start?scope=type:Y", "/listening/x/exam?section=2"); this maps them
 * to the app's own screens. Anything it does not recognise opens the Practice tab.
 */
export function planItemRoute(href: string): AppRoute {
  const [pathPart, queryPart = ""] = href.split("?");
  const path = pathPart.replace(/\/+$/, "") || "/";
  const segments = path.split("/").filter(Boolean);
  const query = new Map<string, string>();
  for (const pair of queryPart.split("&")) {
    if (!pair) continue;
    const [key, value = ""] = pair.split("=");
    query.set(decode(key), decode(value));
  }

  if (segments.length === 1) {
    switch (segments[0]) {
      case "placement":
        return { pathname: "/placement" };
      case "reading":
        return { pathname: "/reading" };
      case "listening":
        return { pathname: "/listening" };
      case "writing":
        return { pathname: "/writing" };
      case "speaking":
        return { pathname: "/speaking" };
    }
  }
  if (segments[0] === "reading" && segments.length >= 2) return { pathname: "/reading/[slug]", params: { slug: decode(segments[1]) } };
  if (segments[0] === "listening" && segments.length >= 2) {
    const section = query.get("section");
    return { pathname: "/listening/[slug]", params: { slug: decode(segments[1]), ...(section && /^\d+$/.test(section) ? { section } : {}) } };
  }
  return { pathname: "/practice" };
}

/** Where "Luyện dạng này" leads from a weak type of the entry test. */
export function practiseTypeRoute(skill: PlanSkill): AppRoute {
  return skill === "LISTENING" ? { pathname: "/listening" } : { pathname: "/reading" };
}

// ---- band progress wording ---------------------------------------------------------------------------------------

export const CHART_NOTE = "Band được quy đổi theo bảng điểm IELTS và chỉ là ước tính. Bài luyện từng phần không được quy đổi thành band.";
export const RETAKE_CAVEAT = "Bài kiểm tra ngắn nên chênh lệch 0.5 band có thể chỉ là dao động.";

/** +0.5 -> "+0.5", -0.5 -> "-0.5", 0 -> "0.0" */
export function formatDelta(delta: number): string {
  const rounded = Math.round(delta * 10) / 10;
  if (rounded > 0) return `+${rounded.toFixed(1)}`;
  if (rounded < 0) return `-${Math.abs(rounded).toFixed(1)}`;
  return "0.0";
}

export type StateCopy = { text: string; cta: string; route: AppRoute };

/** The three "nothing to estimate yet" states; null for ESTIMATE (the card has numbers to show). */
export function stateCopy(status: BandProgress["status"]): StateCopy | null {
  switch (status) {
    case "NO_GOAL":
      return { text: "Đặt band mục tiêu để xem ước tính bạn cần bao lâu nữa.", cta: "Đặt mục tiêu", route: GOAL_EDIT_ROUTE };
    case "NO_BASELINE":
      return { text: "Làm bài kiểm tra đầu vào để có điểm xuất phát, rồi mình ước tính thời gian bạn cần để đạt mục tiêu.", cta: "Làm bài kiểm tra đầu vào", route: { pathname: "/placement" } };
    case "REACHED":
      return { text: "Bạn đã đạt mục tiêu (ước tính) — giữ phong độ hoặc nâng mục tiêu.", cta: "Nâng mục tiêu", route: GOAL_EDIT_ROUTE };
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

export type PaceAdvice = { tone: "ok" | "warn" | "info"; text: string; /** Set for the cases that are fixed by editing the goal. */ editGoal?: boolean };

/** What the exam date means for the ETA. */
export function paceAdvice(progress: Pick<BandProgress, "goal" | "eta">): PaceAdvice | null {
  const { goal, eta } = progress;
  if (!goal || !eta) return null;
  if (eta.examPassed) return { tone: "info", text: "Ngày thi đã qua — cập nhật ngày thi mới để biết bạn có kịp không.", editGoal: true };
  if (!goal.examDate || eta.weeksLeft === null) return { tone: "info", text: "Thêm ngày thi để biết có kịp không.", editGoal: true };
  if (eta.onTrack) return { tone: "ok", text: `Kỳ thi còn ${eta.weeksLeft} tuần — bạn đang đi đúng nhịp (ước tính).` };
  if (eta.exceedsMaxHours || eta.suggestedWeeklyHours === null) {
    return { tone: "warn", text: `Kỳ thi còn ${eta.weeksLeft} tuần — để kịp, ước tính bạn cần hơn ${eta.maxWeeklyHours ?? MAX_WEEKLY_HOURS} giờ/tuần, rất khó thực hiện. Hãy cân nhắc lùi ngày thi hoặc điều chỉnh mục tiêu.` };
  }
  return { tone: "warn", text: `Kỳ thi còn ${eta.weeksLeft} tuần — nên tăng lên khoảng ${eta.suggestedWeeklyHours} giờ/tuần (ước tính).` };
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

/** The retake button: available, or a note with the date when not. */
export function retakeLine(retake: { availableNow: boolean; nextAvailableAt: string | null }, timeZone?: string): RetakeCopy {
  if (retake.availableNow || !retake.nextAvailableAt) return { available: true, label: "Làm lại bài kiểm tra" };
  return { available: false, label: `Có thể làm lại từ ngày ${formatDate(retake.nextAvailableAt, timeZone)}` };
}

/** The message when the server refuses a retake that is too soon. */
export function retakeTooSoonMessage(nextAvailableAt: string | undefined, timeZone?: string, cooldownDays: number = DEFAULT_COOLDOWN_DAYS): string {
  return nextAvailableAt
    ? `Bạn có thể làm lại bài kiểm tra sau ngày ${formatDate(nextAvailableAt, timeZone)} (${cooldownDays} ngày một lần).`
    : `Bạn có thể làm lại bài kiểm tra ${cooldownDays} ngày một lần. Hãy quay lại sau nhé.`;
}

export type ComparisonRow = { label: string; from: string; to: string; delta: string };

/** Reading, Listening and overall, from the previous result to the latest ("+0.5"). */
export function resultComparisonRows(previous: Pick<PlacementResult, "reading" | "listening" | "overallBand">, latest: Pick<PlacementResult, "reading" | "listening" | "overallBand">): ComparisonRow[] {
  const row = (label: string, from: number, to: number): ComparisonRow => ({ label, from: formatBand(from), to: formatBand(to), delta: formatDelta(to - from) });
  return [row("Reading", previous.reading.band, latest.reading.band), row("Listening", previous.listening.band, latest.listening.band), row("Tổng (ước tính)", previous.overallBand, latest.overallBand)];
}

// ---- chart maths -------------------------------------------------------------------------------------------------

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

// ---- failures ----------------------------------------------------------------------------------------------------

export const PLACEMENT_TEXT = {
  unavailable: "Bài kiểm tra đầu vào tạm thời chưa sẵn sàng. Bạn hãy quay lại sau nhé.",
  loadFailed: "Chưa tải được đề. Hãy kiểm tra kết nối và thử lại.",
  limit: "Hôm nay bạn đã làm bài kiểm tra này nhiều lần. Hãy quay lại vào ngày mai.",
  submitFailed: "Chưa nộp được bài. Câu trả lời của bạn vẫn còn đây — hãy thử nộp lại.",
  summaryFailed: "Chưa tải được dữ liệu của bạn. Hãy thử lại.",
} as const;

export function placementLoadFailureText(failure: ApiFailure): string {
  return failure.kind === "http" && failure.code === "PLACEMENT_UNAVAILABLE" ? PLACEMENT_TEXT.unavailable : PLACEMENT_TEXT.loadFailed;
}

/** What went wrong with a submit, read from the API's answer: too soon (with the date), the daily limit, or anything else. */
export function placementSubmitFailure(failure: ApiFailure): { kind: "too_soon"; nextAvailableAt: string | undefined; cooldownDays: number | undefined } | { kind: "limit" } | { kind: "other" } {
  if (failure.kind === "http" && failure.code === "PLACEMENT_RETAKE_TOO_SOON") {
    const next = failure.details?.nextAvailableAt;
    const days = failure.details?.cooldownDays;
    return { kind: "too_soon", nextAvailableAt: typeof next === "string" ? next : undefined, cooldownDays: typeof days === "number" ? days : undefined };
  }
  if (failure.kind === "http" && failure.code === "PLACEMENT_LIMIT_REACHED") return { kind: "limit" };
  return { kind: "other" };
}
