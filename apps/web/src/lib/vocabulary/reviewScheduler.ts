import type {
  SavedLexiconStatus,
  VocabReviewResult,
} from "../../types/readingStudy.types";

/**
 * Pure scheduling logic for the Vocabulary Review Queue (VOC-02).
 *
 * Deliberately free of storage, React and Date.now() so the same function can
 * later run server-side once VOC-04 moves vocabulary to the backend: every
 * caller passes `now` in explicitly.
 */

/** What the learner reports about their own recall, SM-2 style. */
export type VocabReviewGrade = "again" | "hard" | "good" | "easy";

export type VocabReviewSchedulingState = {
  /** Days between the previous review and the one it scheduled. 0 for a word never reviewed. */
  intervalDays: number;
  /** 1 = easiest, 5 = hardest. Used as the ease proxy. */
  difficulty: number;
  reviewCount: number;
  status: SavedLexiconStatus;
};

export type VocabReviewSchedulingOutcome = {
  intervalDays: number;
  difficulty: 1 | 2 | 3 | 4 | 5;
  status: SavedLexiconStatus;
  nextReviewAt: string;
  result: VocabReviewResult;
};

export const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** An "again" card comes back inside the same sitting, not tomorrow. */
export const RELEARN_DELAY_MINUTES = 10;

/** Once a word survives this interval it is treated as mastered. */
export const KNOWN_INTERVAL_DAYS = 21;

/** Keeps long-lived words from drifting years into the future. */
export const MAX_INTERVAL_DAYS = 180;

export const VOCAB_REVIEW_GRADES: VocabReviewGrade[] = [
  "again",
  "hard",
  "good",
  "easy",
];

/**
 * Harder words grow their interval more slowly. Mirrors SM-2's ease factor,
 * expressed through the `difficulty` field SavedLexiconItem already stores.
 */
function getEaseFactor(difficulty: number): number {
  switch (clampDifficulty(difficulty)) {
    case 1:
      return 2.8;
    case 2:
      return 2.5;
    case 3:
      return 2.2;
    case 4:
      return 1.9;
    default:
      return 1.7;
  }
}

function clampDifficulty(value: number): 1 | 2 | 3 | 4 | 5 {
  if (!Number.isFinite(value)) return 3;
  const rounded = Math.round(value);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as 2 | 3 | 4;
}

function clampInterval(days: number): number {
  if (!Number.isFinite(days) || days <= 0) return 0;
  return Math.min(MAX_INTERVAL_DAYS, Math.round(days));
}

/**
 * A learner grade is not the same thing as a quiz answer, so the mapping is
 * explicit: only "again" counts against the learner's accuracy.
 */
export function mapGradeToReviewResult(
  grade: VocabReviewGrade,
): VocabReviewResult {
  if (grade === "again") return "forgot";
  if (grade === "easy") return "easy";
  return "correct";
}

/** Computes the next interval, ease and due date for one graded card. */
export function computeNextSchedule({
  grade,
  state,
  now,
}: {
  grade: VocabReviewGrade;
  state: VocabReviewSchedulingState;
  now: Date;
}): VocabReviewSchedulingOutcome {
  const previousInterval = clampInterval(state.intervalDays);
  const previousDifficulty = clampDifficulty(state.difficulty);
  const ease = getEaseFactor(previousDifficulty);

  let intervalDays: number;
  let difficulty: 1 | 2 | 3 | 4 | 5;

  switch (grade) {
    case "again":
      intervalDays = 0;
      difficulty = clampDifficulty(previousDifficulty + 1);
      break;

    case "hard":
      intervalDays = previousInterval === 0 ? 1 : clampInterval(previousInterval * 1.2);
      difficulty = clampDifficulty(previousDifficulty + 1);
      break;

    case "easy":
      intervalDays =
        previousInterval === 0
          ? 4
          : clampInterval(Math.max(4, previousInterval * ease * 1.4));
      difficulty = clampDifficulty(previousDifficulty - 1);
      break;

    default:
      // "good"
      if (previousInterval === 0) intervalDays = 1;
      else if (previousInterval === 1) intervalDays = 3;
      else intervalDays = clampInterval(previousInterval * ease);
      difficulty = previousDifficulty;
      break;
  }

  const nextReviewAtMs =
    intervalDays === 0
      ? now.getTime() + RELEARN_DELAY_MINUTES * 60 * 1000
      : now.getTime() + intervalDays * MS_PER_DAY;

  const status: SavedLexiconStatus =
    intervalDays >= KNOWN_INTERVAL_DAYS ? "known" : "learning";

  return {
    intervalDays,
    difficulty,
    status,
    nextReviewAt: new Date(nextReviewAtMs).toISOString(),
    result: mapGradeToReviewResult(grade),
  };
}

/**
 * Interval each grade would produce, without committing it — used to label the
 * grade buttons so the learner sees the consequence before choosing.
 */
export function previewGradeIntervals(
  state: VocabReviewSchedulingState,
  now: Date,
): Record<VocabReviewGrade, number> {
  return {
    again: computeNextSchedule({ grade: "again", state, now }).intervalDays,
    hard: computeNextSchedule({ grade: "hard", state, now }).intervalDays,
    good: computeNextSchedule({ grade: "good", state, now }).intervalDays,
    easy: computeNextSchedule({ grade: "easy", state, now }).intervalDays,
  };
}

export function formatIntervalLabel(intervalDays: number): string {
  if (intervalDays <= 0) return `<${RELEARN_DELAY_MINUTES} phút`;
  if (intervalDays === 1) return "1 ngày";
  if (intervalDays < 30) return `${intervalDays} ngày`;
  const months = Math.round(intervalDays / 30);
  return months <= 1 ? "1 tháng" : `${months} tháng`;
}

/**
 * Human-readable "when does this come back" for a stored due date.
 *
 * VOC-10 Phase 2C: `reviewCount` is required, not optional, because a
 * never-reviewed item with a future `nextReviewAt` is a structurally
 * different fact than an already-reviewed item with a future
 * `nextReviewAt` — the former is New != Due V1's own seed
 * (`createdAt + MS_PER_DAY`, see `resolveOrCreateSavedVocabularyItemId`),
 * which has never "come back" for a review at all; the latter genuinely
 * has, and is scheduled to again. Before this fix, both hit the same
 * `diffDays <= 1 -> "Ôn lại trong hôm nay"` branch, so a word saved
 * seconds ago could misleadingly read "review again today" — the
 * deferred Phase-2 copy issue this closes. Both VocabularyCard and
 * VocabularyItemInspector call this one function; no second timing
 * formatter exists anywhere in the vocabulary UI.
 */
export function formatDueLabel(
  nextReviewAt: string | undefined,
  reviewCount: number,
  now: Date,
): string {
  if (!nextReviewAt) return "Chưa ôn lần nào";

  const dueMs = Date.parse(nextReviewAt);
  if (Number.isNaN(dueMs)) return "Chưa ôn lần nào";

  const diffMs = dueMs - now.getTime();
  if (diffMs <= 0) return "Đến hạn ôn";

  const diffDays = Math.ceil(diffMs / MS_PER_DAY);

  if (reviewCount === 0) {
    return `Ôn lần đầu sau ${formatIntervalLabel(diffDays)}`;
  }

  if (diffDays <= 1) return "Ôn lại trong hôm nay";
  return `Ôn lại sau ${formatIntervalLabel(diffDays)}`;
}
