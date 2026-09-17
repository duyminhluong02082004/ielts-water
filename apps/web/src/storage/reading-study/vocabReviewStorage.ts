import type {
  VocabReviewLog,
  VocabReviewMode,
  VocabReviewResult,
} from "../../types/readingStudy.types";
import {
  computeNextSchedule,
  type VocabReviewGrade,
  type VocabReviewSchedulingState,
} from "../../lib/vocabulary/reviewScheduler";
import {
  appendVocabReviewLogV2,
  applyReviewScheduleById,
  resolveSavedVocabularyItemId,
} from "./vocabularyIdentityStorage";

const VOCAB_REVIEW_LOGS_STORAGE_KEY =
  "ielts-water:reading-study:vocab-review-logs";

function canUseLocalStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readVocabReviewLogs(): VocabReviewLog[] {
  if (!canUseLocalStorage()) return [];

  try {
    const rawValue = window.localStorage.getItem(
      VOCAB_REVIEW_LOGS_STORAGE_KEY,
    );

    if (!rawValue) return [];

    const parsedValue = JSON.parse(rawValue);

    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch {
    return [];
  }
}

function createVocabReviewLogId() {
  return `review-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export function listVocabReviewLogsByLesson(lessonId: string) {
  return readVocabReviewLogs().filter((log) => log.lessonId === lessonId);
}

/**
 * VOC-08: every log in the store, unfiltered, in on-disk order — a raw
 * reader, not a semantic interpretation layer. No filtering, no learning-
 * state logic, no scheduler mutation. This is the one-read primitive the
 * identity-migration orchestration (vocabularyIdentityStorage.ts) needs to
 * build its own in-memory `${lessonId}:${entryId}` index across every
 * saved item at once, without that module reaching into this store's own
 * localStorage key directly — this module stays the sole owner of
 * VOCAB_REVIEW_LOGS_STORAGE_KEY. Prefer listVocabReviewLogsByLesson/
 * listVocabReviewLogsByEntry for a single lesson/word.
 */
export function listAllVocabReviewLogs(): VocabReviewLog[] {
  return readVocabReviewLogs();
}

/**
 * VOC-08 Foundation B — legacy bootstrap reader, functionally identical to
 * `listAllVocabReviewLogs` above but named and scoped explicitly for
 * migration bootstrap only: always reads the raw legacy shape, never
 * invokes migration, never resolves through the new identity stores. This
 * is the ONLY function `vocabularyIdentityStorage.ts` is allowed to call
 * for legacy review-log data. `listAllVocabReviewLogs` is kept as-is
 * (unused post-cutover, since nothing else ever called it either) rather
 * than renamed, so the prior round's accepted "generic storage accessor"
 * decision isn't quietly contradicted — this is a second, narrower export
 * over the same private reader, not a replacement.
 */
export function readLegacyVocabReviewLogsForMigration(): VocabReviewLog[] {
  return readVocabReviewLogs();
}

/**
 * VOC-06A: every log entry for one saved occurrence, newest first — the
 * smallest read helper needed to show a word's own review history. Reuses
 * the same store as listVocabReviewLogsByLesson; no second history store.
 */
export function listVocabReviewLogsByEntry(
  lessonId: string,
  entryId: string,
): VocabReviewLog[] {
  return readVocabReviewLogs()
    .filter((log) => log.lessonId === lessonId && log.entryId === entryId)
    .sort(
      (first, second) =>
        new Date(second.reviewedAt).getTime() -
        new Date(first.reviewedAt).getTime(),
    );
}

/**
 * VOC-06A: Quiz is extra practice, not scheduled review — it appends its own
 * VocabReviewLog (mode "multiple_choice", preserving quiz history exactly as
 * before) but must NOT touch the SavedLexiconItem fields the spaced-repetition
 * scheduler owns (reviewCount/correctCount/wrongCount/lastReviewedAt),
 * otherwise a word the learner only ever quizzes on would silently look
 * scheduler-reviewed (inflating the "due items already in the learning loop"
 * split and the "needs review" sort) without ever having gone through
 * recordReviewQueueGrade. This used to also call
 * recordSavedLexiconItemReviewResult — removed, and that function deleted
 * outright since this was its only caller. Items saved before this fix may
 * still carry quiz-inflated reviewCount/correctCount/wrongCount from before —
 * see this function's own history for how those got there; there is no
 * migration to retroactively separate quiz answers from scheduled reviews in
 * those existing numbers, only a guarantee that no new write mixes them in.
 *
 * VOC-08 Foundation B — repointed: resolves the source-facing caller's
 * (entryId, lessonId) to a savedVocabularyItemId (lookup-only, never
 * creates — Quiz only ever plays on already-saved items) and appends a
 * VocabReviewLogV2 keyed by that id. A resolution failure (should not
 * happen — Quiz's pool is built from already-loaded saved items) is a
 * controlled no-match: nothing is written, no identity is fabricated, no
 * crash.
 */
export function recordQuizAnswer({
  lessonId,
  entryId,
  mode,
  result,
}: {
  lessonId: string;
  entryId: string;
  mode: VocabReviewMode;
  result: VocabReviewResult;
}) {
  const savedVocabularyItemId = resolveSavedVocabularyItemId({
    entryId,
    lessonId,
  });
  if (savedVocabularyItemId === null) return;

  appendVocabReviewLogV2({
    id: createVocabReviewLogId(),
    savedVocabularyItemId,
    mode,
    result,
    reviewedAt: new Date().toISOString(),
  });
}

/**
 * Records one graded card from the Vocabulary Review Queue (VOC-02): appends a
 * VocabReviewLog and moves the word's own schedule forward. Returns the
 * computed schedule so the UI can tell the learner when the word comes back.
 *
 * VOC-06A: the log also preserves the raw `grade` and the interval going
 * into/out of this review — `result` alone can't tell "hard" and "good"
 * apart (see VocabReviewLog's own doc comment), and the before/after
 * interval is the smallest evidence of the schedule actually moving,
 * without snapshotting the whole item into every log entry.
 *
 * VOC-08 Foundation B — repointed: resolves the source-facing caller's
 * (entryId, lessonId) to a savedVocabularyItemId (lookup-only), then
 * mutates scheduler state and appends history by that id — never by
 * compound legacy identity. `computeNextSchedule` (the scheduler itself)
 * is untouched: this function only changes WHICH identity the outcome is
 * written against, never how the outcome is computed. The schedule is
 * always computed and returned even if resolution fails (so the UI's
 * interval preview never breaks), but nothing is written to storage
 * without a resolved identity — no fabricated identity, no crash.
 */
export function recordReviewQueueGrade({
  lessonId,
  entryId,
  grade,
  state,
  now = new Date(),
}: {
  lessonId: string;
  entryId: string;
  grade: VocabReviewGrade;
  state: VocabReviewSchedulingState;
  now?: Date;
}) {
  const outcome = computeNextSchedule({ grade, state, now });
  const reviewedAt = now.toISOString();

  const savedVocabularyItemId = resolveSavedVocabularyItemId({
    entryId,
    lessonId,
  });

  if (savedVocabularyItemId !== null) {
    appendVocabReviewLogV2({
      id: createVocabReviewLogId(),
      savedVocabularyItemId,
      mode: "quick_recall",
      result: outcome.result,
      reviewedAt,
      grade,
      intervalBeforeDays: state.intervalDays,
      intervalAfterDays: outcome.intervalDays,
    });

    applyReviewScheduleById(savedVocabularyItemId, {
      result: outcome.result,
      status: outcome.status,
      difficulty: outcome.difficulty,
      nextReviewAt: outcome.nextReviewAt,
      reviewIntervalDays: outcome.intervalDays,
      reviewedAt,
    });
  }

  return outcome;
}
