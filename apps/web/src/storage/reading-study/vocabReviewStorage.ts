import type {
  VocabReviewLog,
  VocabReviewMode,
  VocabReviewResult,
} from "../../types/readingStudy.types";
import {
  applySavedLexiconItemReviewSchedule,
  recordSavedLexiconItemReviewResult,
} from "./vocabPackStorage";
import {
  computeNextSchedule,
  type VocabReviewGrade,
  type VocabReviewSchedulingState,
} from "../../lib/vocabulary/reviewScheduler";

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

function writeVocabReviewLogs(logs: VocabReviewLog[]) {
  if (!canUseLocalStorage()) return;

  window.localStorage.setItem(
    VOCAB_REVIEW_LOGS_STORAGE_KEY,
    JSON.stringify(logs),
  );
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
 * Appends a VocabReviewLog and updates the matching SavedLexiconItem's
 * review stats in one call. Each storage file still owns exactly one key —
 * this just orchestrates both writes for a single quiz answer.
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
  const log: VocabReviewLog = {
    id: createVocabReviewLogId(),
    entryId,
    lessonId,
    mode,
    result,
    reviewedAt: new Date().toISOString(),
  };

  writeVocabReviewLogs([...readVocabReviewLogs(), log]);

  recordSavedLexiconItemReviewResult({ lessonId, entryId, result });
}

/**
 * Records one graded card from the Vocabulary Review Queue (VOC-02): appends a
 * VocabReviewLog and moves the word's own schedule forward. Returns the
 * computed schedule so the UI can tell the learner when the word comes back.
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

  const log: VocabReviewLog = {
    id: createVocabReviewLogId(),
    entryId,
    lessonId,
    mode: "quick_recall",
    result: outcome.result,
    reviewedAt,
  };

  writeVocabReviewLogs([...readVocabReviewLogs(), log]);

  applySavedLexiconItemReviewSchedule({
    lessonId,
    entryId,
    result: outcome.result,
    status: outcome.status,
    difficulty: outcome.difficulty,
    nextReviewAt: outcome.nextReviewAt,
    reviewIntervalDays: outcome.intervalDays,
    reviewedAt,
  });

  return outcome;
}
