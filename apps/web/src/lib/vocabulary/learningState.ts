import type { VocabReviewLog } from "../../types/readingStudy.types";
import { KNOWN_INTERVAL_DAYS, type VocabReviewGrade } from "./reviewScheduler";

/**
 * VOC-06B: a word's derived learning STRENGTH — deliberately a separate
 * axis from review TIMING (due/not due, owned by reviewQueue.ts). A word
 * can be Mastered and due today at the same time: being due only means
 * it's time to test the memory again, it says nothing about how well the
 * learner currently knows the word right now. Never derive this from
 * due-ness — deriveVocabularyLearningState below has no access to
 * nextReviewAt/due-ness at all, by construction, not by convention.
 */
export type VocabularyLearningState =
  | "needs_attention"
  | "still_learning"
  | "getting_stronger"
  | "mastered";

/**
 * Why the state came out the way it did. Kept as semantic codes, not
 * learner-facing copy — VOC-06C maps these to Vietnamese text; this module
 * only ever returns reason codes, never strings meant for display.
 */
export type VocabularyLearningStateReason =
  | "last_review_again"
  | "mastery_interval_reached"
  | "consecutive_successful_reviews"
  | "insufficient_learning_evidence";

export type VocabularyLearningStateResult = {
  state: VocabularyLearningState;
  reason: VocabularyLearningStateReason;
};

const POSITIVE_GRADES: ReadonlySet<VocabReviewGrade> = new Set([
  "good",
  "easy",
]);

/**
 * Recovers the raw grade a legacy log (written before VOC-06A added the
 * `grade` field) didn't store — but ONLY where the mapping is unambiguous.
 * mapGradeToReviewResult (reviewScheduler.ts) sends "again" -> "forgot" and
 * "easy" -> "easy" one-to-one, so either result value alone proves the
 * original grade with no guessing involved. "correct" is the one result
 * value shared by BOTH "hard" and "good" (mapGradeToReviewResult's own
 * `default` branch) — for that case this deliberately returns undefined
 * rather than picking one, exactly the "do not infer Hard vs Good from
 * legacy result: correct" requirement. Never asked to resolve a
 * "multiple_choice" log's grade — those are filtered out entirely before
 * this ever runs, see getScheduledReviewLogsNewestFirst.
 */
function getEffectiveGrade(log: VocabReviewLog): VocabReviewGrade | undefined {
  if (log.grade) return log.grade;
  if (log.result === "forgot") return "again";
  if (log.result === "easy") return "easy";
  return undefined;
}

/**
 * Newest-first, scheduled-review-only view of a word's log history — the
 * one place this module reaches into raw logs, so every check in
 * deriveVocabularyLearningState reads from the same filtered/ordered list.
 * Quiz answers (mode: "multiple_choice") never reach this list at all:
 * Quiz is extra practice, never scheduler evidence (VOC-06A already
 * stopped Quiz from writing to an item's own schedule; this is the
 * read-side mirror of that same rule — a word reviewed only via Quiz has
 * an empty list here regardless of how many quiz logs exist).
 */
function getScheduledReviewLogsNewestFirst(
  logs: VocabReviewLog[],
): VocabReviewLog[] {
  return logs
    .filter((log) => log.mode === "quick_recall")
    .slice()
    .sort(
      (a, b) =>
        new Date(b.reviewedAt).getTime() - new Date(a.reviewedAt).getTime(),
    );
}

/**
 * Pure, deterministic, side-effect-free derivation of a word's learning
 * strength. Takes the item's current `reviewIntervalDays` (the scheduler's
 * own live interval — see point B below for why this, not `status`) and
 * its full log history (any mode, any order; filtered/sorted internally,
 * see getScheduledReviewLogsNewestFirst).
 *
 * Precedence, checked in this exact order — each step only runs if every
 * step before it did not already return:
 *
 * A. Needs Attention — the most recent scheduled review's effective grade
 *    was "again". Direct evidence the learner could not recall the word
 *    on the last scheduled attempt. Never inferred merely from due-ness,
 *    and "hard" never counts here — only a literal "again".
 *
 * B. Mastered — `reviewIntervalDays >= KNOWN_INTERVAL_DAYS` (21, the
 *    existing, unchanged scheduler threshold), and the word did not just
 *    fail (A already excluded that above, so this never overrides a fresh
 *    "again"). Reversible — a later "again" moves it back out on its own
 *    next derivation, nothing here is a one-way ratchet. Deliberately
 *    reads the CURRENT scheduler interval, never the legacy `status`
 *    field: before VOC-06A, a learner could manually force
 *    `status: "known"` with no matching interval (VocabularyCard's now-
 *    removed toggle), so `status` alone was never trustworthy mastery
 *    evidence and still isn't for old records it already touched.
 *
 * C. Getting Stronger — at least 2 scheduled reviews exist, the 2 most
 *    recent both have a resolvable effective grade of "good" or "easy"
 *    (an ambiguous legacy "correct" result with no recoverable grade does
 *    NOT count as positive — it counts as unresolvable, same as missing),
 *    AND the newest one carries both interval snapshots and shows real
 *    growth (`intervalAfterDays > intervalBeforeDays`). Never derived from
 *    aggregate counters (reviewCount/correctCount/wrongCount) or from any
 *    Quiz activity — both deliberately unused here.
 *
 * D. Still Learning — everything else falls here: never reviewed, exactly
 *    one good review, a latest "hard", or legacy history too thin or too
 *    ambiguous to trust as positive-trend evidence. This is the
 *    conservative default, never a guess.
 */
export function deriveVocabularyLearningState({
  reviewIntervalDays,
  logs,
}: {
  reviewIntervalDays: number;
  logs: VocabReviewLog[];
}): VocabularyLearningStateResult {
  const [mostRecent, secondMostRecent] =
    getScheduledReviewLogsNewestFirst(logs);

  // A. Needs Attention.
  if (mostRecent && getEffectiveGrade(mostRecent) === "again") {
    return { state: "needs_attention", reason: "last_review_again" };
  }

  // B. Mastered.
  if (reviewIntervalDays >= KNOWN_INTERVAL_DAYS) {
    return { state: "mastered", reason: "mastery_interval_reached" };
  }

  // C. Getting Stronger.
  if (mostRecent && secondMostRecent) {
    const mostRecentGrade = getEffectiveGrade(mostRecent);
    const secondMostRecentGrade = getEffectiveGrade(secondMostRecent);

    const bothRecentReviewsPositive =
      mostRecentGrade !== undefined &&
      secondMostRecentGrade !== undefined &&
      POSITIVE_GRADES.has(mostRecentGrade) &&
      POSITIVE_GRADES.has(secondMostRecentGrade);

    const newestReviewShowsIntervalGrowth =
      typeof mostRecent.intervalBeforeDays === "number" &&
      typeof mostRecent.intervalAfterDays === "number" &&
      mostRecent.intervalAfterDays > mostRecent.intervalBeforeDays;

    if (bothRecentReviewsPositive && newestReviewShowsIntervalGrowth) {
      return {
        state: "getting_stronger",
        reason: "consecutive_successful_reviews",
      };
    }
  }

  // D. Still Learning (default).
  return { state: "still_learning", reason: "insufficient_learning_evidence" };
}
