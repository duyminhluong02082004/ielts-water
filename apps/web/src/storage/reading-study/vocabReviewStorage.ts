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
  removeVocabReviewLogV2ById,
  resolveSavedVocabularyItemForUpdate,
  type SavedVocabularyItemReference,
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
 * state logic, no scheduler mutation. The generic complete-read-surface
 * accessor over this store, kept alongside the narrower
 * listVocabReviewLogsByLesson/listVocabReviewLogsByEntry for whichever
 * future caller needs every legacy log at once — no live caller today
 * (the identity-migration bootstrap below reads through its own
 * dedicated `readLegacyVocabReviewLogsForMigration` instead, kept
 * separate so migration's contract can't drift if this one ever gains a
 * live, non-migration caller).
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
 * for legacy review-log data — kept as a distinct export (not a shared
 * call into `listAllVocabReviewLogs`) so migration's bootstrap contract
 * stays pinned to its own function even if the generic accessor above
 * ever changes for an unrelated live caller.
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
 * Appends a VocabReviewLogV2 keyed by the learner-owned id: the one the
 * caller passes, or (quiz inside a lesson) the one its source reference
 * resolves to. Never creates an identity. Returns whether the answer was
 * stored — false when the word no longer exists or the browser refused the
 * write — so the UI can say so.
 */
export function recordQuizAnswer({
  savedVocabularyItemId: knownId,
  lessonId,
  entryId,
  mode,
  result,
}: SavedVocabularyItemReference & {
  mode: VocabReviewMode;
  result: VocabReviewResult;
}): boolean {
  const savedVocabularyItemId = resolveSavedVocabularyItemForUpdate({
    savedVocabularyItemId: knownId,
    entryId,
    lessonId,
  });
  if (savedVocabularyItemId === null) return false;

  try {
    appendVocabReviewLogV2({
      id: createVocabReviewLogId(),
      savedVocabularyItemId,
      mode,
      result,
      reviewedAt: new Date().toISOString(),
    });
    return true;
  } catch {
    return false; // storage full or blocked
  }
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
 * History and schedule are written against the learner-owned id, never by
 * compound legacy identity, and never against a fabricated one.
 * `computeNextSchedule` (the scheduler itself) is untouched. The schedule is
 * always computed and returned, but only `saved: true` means it was stored:
 * the caller must not announce it otherwise. The log entry and the schedule
 * are kept together or not at all — sync sends one review per count, read
 * from the log.
 */
export function recordReviewQueueGrade({
  savedVocabularyItemId: knownId,
  lessonId,
  entryId,
  grade,
  state,
  now = new Date(),
}: SavedVocabularyItemReference & {
  grade: VocabReviewGrade;
  state: VocabReviewSchedulingState;
  now?: Date;
}) {
  const outcome = computeNextSchedule({ grade, state, now });
  const reviewedAt = now.toISOString();

  const savedVocabularyItemId = resolveSavedVocabularyItemForUpdate({
    savedVocabularyItemId: knownId,
    entryId,
    lessonId,
  });
  if (savedVocabularyItemId === null) return { ...outcome, saved: false };

  const logId = createVocabReviewLogId();
  let isLogWritten = false;
  try {
    appendVocabReviewLogV2({
      id: logId,
      savedVocabularyItemId,
      mode: "quick_recall",
      result: outcome.result,
      reviewedAt,
      grade,
      intervalBeforeDays: state.intervalDays,
      intervalAfterDays: outcome.intervalDays,
    });
    isLogWritten = true;

    applyReviewScheduleById(savedVocabularyItemId, {
      result: outcome.result,
      status: outcome.status,
      difficulty: outcome.difficulty,
      nextReviewAt: outcome.nextReviewAt,
      reviewIntervalDays: outcome.intervalDays,
      reviewedAt,
    });
    return { ...outcome, saved: true };
  } catch {
    // Storage full or blocked. Taking the entry back only shrinks the store.
    if (isLogWritten) removeVocabReviewLogV2ById(logId);
    return { ...outcome, saved: false };
  }
}
