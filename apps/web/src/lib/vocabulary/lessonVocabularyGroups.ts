import type { UnifiedVocabularyItem } from "./vocabularyData";
import { isVocabularyItemDue } from "./reviewQueue";

// RD-21C: "From Your Reading" lesson collections — derived purely from
// existing per-item provenance (lessonId/lessonTitle) and review state,
// never a persisted folder/collection record. Grouping the same
// `UnifiedVocabularyItem[]` /vocabulary already loads by lessonId is the
// whole mechanism; nothing new is stored.
export type LessonVocabularyGroup = {
  lessonId: string;
  lessonTitle: string;
  items: UnifiedVocabularyItem[];
  savedCount: number;
  dueCount: number;
  // The latest real vocabulary-activity timestamp for this lesson's saved
  // items (max of savedAt / lastReviewedAt across all of them) — see the
  // doc comment on groupVocabularyByLesson for why this is deliberately
  // never called "last studied".
  lastActivityAt: string | null;
};

function parseTimestamp(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

// RD-21C timestamp semantics (corrected product-language issue): nothing in
// this data records that the learner *studied* a Reading lesson — only that
// a vocabulary item was saved (savedAt) or reviewed (lastReviewedAt). "Last
// studied" would claim more than either field supports. The latest of the
// two, across a lesson's saved items, is the narrowest truthful claim —
// "the most recent moment something happened to this lesson's saved
// vocabulary" — and is surfaced at the call site as "Last vocabulary
// activity", never "Last studied".
export function groupVocabularyByLesson(
  items: UnifiedVocabularyItem[],
  now: Date,
): LessonVocabularyGroup[] {
  const byLesson = new Map<string, UnifiedVocabularyItem[]>();

  for (const item of items) {
    const existing = byLesson.get(item.lessonId);
    if (existing) {
      existing.push(item);
    } else {
      byLesson.set(item.lessonId, [item]);
    }
  }

  const groups: LessonVocabularyGroup[] = [];

  for (const [lessonId, lessonItems] of byLesson) {
    let dueCount = 0;
    let lastActivityMs: number | null = null;

    for (const item of lessonItems) {
      if (isVocabularyItemDue(item, now)) dueCount += 1;

      const savedMs = parseTimestamp(item.savedAt);
      const reviewedMs = parseTimestamp(item.lastReviewedAt);
      const latest = Math.max(savedMs ?? -Infinity, reviewedMs ?? -Infinity);

      if (
        latest !== -Infinity &&
        (lastActivityMs === null || latest > lastActivityMs)
      ) {
        lastActivityMs = latest;
      }
    }

    groups.push({
      lessonId,
      lessonTitle: lessonItems[0].lessonTitle,
      items: lessonItems,
      savedCount: lessonItems.length,
      dueCount,
      lastActivityAt:
        lastActivityMs === null ? null : new Date(lastActivityMs).toISOString(),
    });
  }

  // Most actionable first (due words), then most recently active — a
  // learner-value ordering, not alphabetical/creation order.
  return groups.sort((a, b) => {
    if (a.dueCount !== b.dueCount) return b.dueCount - a.dueCount;

    const aMs = parseTimestamp(a.lastActivityAt ?? undefined) ?? 0;
    const bMs = parseTimestamp(b.lastActivityAt ?? undefined) ?? 0;
    return bMs - aMs;
  });
}
