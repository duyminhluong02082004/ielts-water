import type { UnifiedVocabularyItem } from "./vocabularyData";
import { MS_PER_DAY, type VocabReviewSchedulingState } from "./reviewScheduler";

/**
 * Turns the learner's saved vocabulary into a due-based review queue (VOC-02).
 *
 * This is deliberately separate from `vocabQuizBuilder`: the quiz picks any
 * items and scores them, the queue only serves what the scheduler says is due
 * and feeds the result back into each word's own schedule.
 */

export type VocabularyReviewQueueSummary = {
  /** Items whose nextReviewAt has passed (or that were never reviewed). */
  dueCount: number;
  /** Due items that have never been reviewed at all. */
  newDueCount: number;
  /** Due items already in the learning loop. */
  learningDueCount: number;
  /** Not due yet, but due within the next 24h. */
  dueSoonCount: number;
  scheduledCount: number;
  /** Earliest upcoming due date among items that are not due yet. */
  nextDueAt?: string;
};

export const DEFAULT_REVIEW_SESSION_SIZE = 20;

function parseTimestamp(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

// RD-21B: narrowed to the two fields this predicate actually reads, rather
// than requiring a full UnifiedVocabularyItem — so Reading Review's lesson
// vocabulary bridge can call the exact same due predicate directly against
// a raw SavedLexiconItem (which already carries status/nextReviewAt) without
// first building a full unified item, and without a second, re-implemented
// due check drifting from this one. UnifiedVocabularyItem still satisfies
// this type, so every existing caller is unaffected.
type DueScheduleFields = Pick<UnifiedVocabularyItem, "status" | "nextReviewAt">;

/**
 * Items the learner has hidden are never scheduled — everything else is, so a
 * word saved five minutes ago is due immediately for its first look.
 */
export function isSchedulableVocabularyItem(item: DueScheduleFields) {
  return item.status !== "hidden";
}

export function isVocabularyItemDue(
  item: DueScheduleFields,
  now: Date,
): boolean {
  if (!isSchedulableVocabularyItem(item)) return false;

  const dueMs = parseTimestamp(item.nextReviewAt);
  if (dueMs === null) return true;

  return dueMs <= now.getTime();
}

/**
 * Recovers the previous interval for an item. `reviewIntervalDays` is written
 * by the queue itself; the lastReviewedAt→nextReviewAt fallback covers items
 * scheduled before that field existed.
 */
export function getSchedulingState(
  item: UnifiedVocabularyItem,
): VocabReviewSchedulingState {
  let intervalDays = item.reviewIntervalDays ?? 0;

  if (!intervalDays) {
    const lastMs = parseTimestamp(item.lastReviewedAt);
    const dueMs = parseTimestamp(item.nextReviewAt);
    if (lastMs !== null && dueMs !== null && dueMs > lastMs) {
      intervalDays = Math.round((dueMs - lastMs) / MS_PER_DAY);
    }
  }

  return {
    intervalDays: intervalDays > 0 ? intervalDays : 0,
    difficulty: item.difficulty || 3,
    reviewCount: item.reviewCount || 0,
    status: item.status,
  };
}

/**
 * Most-overdue first, then words never reviewed (oldest save first) so a
 * backlog never buries the words the learner saved earliest.
 */
function compareQueueOrder(
  a: UnifiedVocabularyItem,
  b: UnifiedVocabularyItem,
): number {
  const aDue = parseTimestamp(a.nextReviewAt);
  const bDue = parseTimestamp(b.nextReviewAt);

  if (aDue !== null && bDue !== null) return aDue - bDue;
  if (aDue !== null) return -1;
  if (bDue !== null) return 1;

  return (
    (parseTimestamp(a.savedAt) ?? 0) - (parseTimestamp(b.savedAt) ?? 0)
  );
}

export function buildVocabularyReviewQueue(
  items: UnifiedVocabularyItem[],
  {
    now,
    limit = DEFAULT_REVIEW_SESSION_SIZE,
  }: { now: Date; limit?: number },
): UnifiedVocabularyItem[] {
  const dueItems = items
    .filter((item) => isVocabularyItemDue(item, now))
    .sort(compareQueueOrder);

  return limit > 0 ? dueItems.slice(0, limit) : dueItems;
}

export function summarizeVocabularyReviewQueue(
  items: UnifiedVocabularyItem[],
  now: Date,
): VocabularyReviewQueueSummary {
  const soonThresholdMs = now.getTime() + MS_PER_DAY;

  let dueCount = 0;
  let newDueCount = 0;
  let learningDueCount = 0;
  let dueSoonCount = 0;
  let scheduledCount = 0;
  let nextDueAtMs: number | null = null;

  for (const item of items) {
    if (!isSchedulableVocabularyItem(item)) continue;

    scheduledCount += 1;

    if (isVocabularyItemDue(item, now)) {
      dueCount += 1;
      if ((item.reviewCount || 0) === 0) newDueCount += 1;
      else learningDueCount += 1;
      continue;
    }

    const dueMs = parseTimestamp(item.nextReviewAt);
    if (dueMs === null) continue;

    if (dueMs <= soonThresholdMs) dueSoonCount += 1;
    if (nextDueAtMs === null || dueMs < nextDueAtMs) nextDueAtMs = dueMs;
  }

  return {
    dueCount,
    newDueCount,
    learningDueCount,
    dueSoonCount,
    scheduledCount,
    nextDueAt:
      nextDueAtMs === null ? undefined : new Date(nextDueAtMs).toISOString(),
  };
}
