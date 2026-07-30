import type {
  VocabReviewLog,
  VocabReviewMode,
  VocabReviewResult,
} from "../../types/readingStudy.types";
import { recordSavedLexiconItemReviewResult } from "./vocabPackStorage";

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
