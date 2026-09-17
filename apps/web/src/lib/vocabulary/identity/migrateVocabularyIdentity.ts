import type {
  SavedLexiconItem,
  VocabReviewLog,
} from "../../../types/readingStudy.types";
import type {
  SavedVocabularyItem,
  VocabularyProvenance,
  VocabReviewLogV2,
} from "../../../types/vocabularyIdentity.types";
import {
  classifySavedEntrySource,
  type ManualLexiconSelectionMap,
  type TeacherLexiconMap,
} from "./classifyVocabularySource";
import type { LocalIdFactory } from "./localId";

/**
 * VOC-08 Foundation A — the migration core.
 *
 * Deliberately pure: no localStorage reads/writes, no `Date.now()`/
 * `Math.random()` of its own (id minting is injected — see `localId.ts`
 * and the "ID generation" section of the identity-foundation plan), no
 * imports from any storage module. Every input is a plain array or map;
 * every output is a plain array. This is what makes it directly testable
 * with in-memory fixtures and deterministic injected id factories, with no
 * localStorage shim required for the core logic itself (see
 * `verify-vocabulary-identity-migration.ts`).
 *
 * Locked rule, enforced by construction, not by a dedup check: this
 * function never compares one row's `normalizedTerm` against another's.
 * Each `SavedLexiconItem` is processed independently — two rows with an
 * identical normalized term simply produce two independent
 * `SavedVocabularyItem`s. There is no merge path here to accidentally
 * trigger.
 */

export type MigrationInput = {
  savedLexiconItems: SavedLexiconItem[];
  reviewLogs: VocabReviewLog[];
  teacherMap: TeacherLexiconMap;
  manualMap: ManualLexiconSelectionMap;
  createSavedVocabularyItemId: LocalIdFactory;
  createProvenanceId: LocalIdFactory;
};

export type MigrationResult = {
  savedVocabularyItems: SavedVocabularyItem[];
  provenanceRecords: VocabularyProvenance[];
  migratedReviewLogs: VocabReviewLogV2[];
  /**
   * Legacy logs whose `${lessonId}:${entryId}` matched no migrated saved
   * item (e.g. a log for a word later removed via `removeSavedLexiconItem`
   * — today's code allows this, logs are never cascade-deleted). Preserved
   * verbatim, in their original legacy shape — never silently dropped.
   */
  orphanedReviewLogs: VocabReviewLog[];
};

function legacyItemKey(lessonId: string, entryId: string): string {
  return `${lessonId}:${entryId}`;
}

export function migrateVocabularyIdentity({
  savedLexiconItems,
  reviewLogs,
  teacherMap,
  manualMap,
  createSavedVocabularyItemId,
  createProvenanceId,
}: MigrationInput): MigrationResult {
  const savedVocabularyItems: SavedVocabularyItem[] = [];
  const provenanceRecords: VocabularyProvenance[] = [];

  // Only ever holds Reading-authored rows today, but the key is the exact
  // compound (lessonId, entryId) the legacy review-log grouping already
  // trusts (see vocabularyData.ts's groupVocabReviewLogsByItem) — reused
  // here as the migration's own old-identity -> new-identity map.
  const newIdByLegacyKey = new Map<string, string>();

  for (const saved of savedLexiconItems) {
    const classification = classifySavedEntrySource({
      entryId: saved.entryId,
      teacherMap,
      manualMap,
    });

    const newId = createSavedVocabularyItemId();

    savedVocabularyItems.push({
      id: newId,
      normalizedTerm: classification.normalizedTerm,

      status: saved.status,
      difficulty: saved.difficulty,
      reviewCount: saved.reviewCount,
      correctCount: saved.correctCount,
      wrongCount: saved.wrongCount,
      lastReviewedAt: saved.lastReviewedAt,
      nextReviewAt: saved.nextReviewAt,
      reviewIntervalDays: saved.reviewIntervalDays,
      userNote: saved.userNote,

      createdAt: saved.savedAt,
    });

    provenanceRecords.push({
      id: createProvenanceId(),
      savedVocabularyItemId: newId,

      skill: "reading",
      sourceRef: saved.lessonId,
      sourceKind: classification.sourceKind,
      authoredContentRef: classification.authoredContentRef,
      occurrenceRef: classification.occurrenceRef,

      encounteredAt: saved.savedAt,
    });

    newIdByLegacyKey.set(
      legacyItemKey(saved.lessonId, saved.entryId),
      newId,
    );
  }

  const migratedReviewLogs: VocabReviewLogV2[] = [];
  const orphanedReviewLogs: VocabReviewLog[] = [];

  for (const log of reviewLogs) {
    const savedVocabularyItemId = newIdByLegacyKey.get(
      legacyItemKey(log.lessonId, log.entryId),
    );

    if (savedVocabularyItemId === undefined) {
      orphanedReviewLogs.push(log);
      continue;
    }

    migratedReviewLogs.push({
      // Log ids already identify one review EVENT (not a word) and are
      // already opaque/unique by construction (createVocabReviewLogId) —
      // reused verbatim, never re-minted.
      id: log.id,
      savedVocabularyItemId,

      mode: log.mode,
      result: log.result,
      reviewedAt: log.reviewedAt,

      grade: log.grade,
      intervalBeforeDays: log.intervalBeforeDays,
      intervalAfterDays: log.intervalAfterDays,
    });
  }

  return {
    savedVocabularyItems,
    provenanceRecords,
    migratedReviewLogs,
    orphanedReviewLogs,
  };
}
