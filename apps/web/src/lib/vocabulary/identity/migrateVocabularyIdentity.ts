import type {
  SavedLexiconItem,
  VocabReviewLog,
} from "../../../types/readingStudy.types";
import type {
  SavedVocabularyItem,
  UnresolvedLegacyVocabularyRow,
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
 * VOC-08 Foundation A/A2 — the migration core.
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
 *
 * Foundation A2: a row is only ever turned into a `SavedVocabularyItem`
 * (with a real, resolved `term`) when `classifySavedEntrySource` actually
 * resolves it. A row that resolves to neither a Teacher Lexicon entry nor
 * a Manual/Quick Translate selection is quarantined into
 * `unresolvedSavedItems` instead — the "one legacy row -> one learner-
 * owned item" invariant holds for every *resolvable* row, not every row
 * unconditionally.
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
  /**
   * VOC-08 Foundation A2 — legacy rows whose `entryId` resolved to no real
   * lexical source (see `classifySavedEntrySource`'s `null` case). Never
   * turned into a `SavedVocabularyItem`, never dropped — see
   * `UnresolvedLegacyVocabularyRow`'s own doc comment for why fabricating
   * a `term` here would be worse than surfacing the integrity problem.
   */
  unresolvedSavedItems: UnresolvedLegacyVocabularyRow[];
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
  const unresolvedSavedItems: UnresolvedLegacyVocabularyRow[] = [];

  // Only ever holds Reading-authored rows today. The key is the exact
  // compound (lessonId, entryId) legacy `VocabReviewLog` rows carry — this
  // migration's own old-identity -> new-identity map, used only to attach
  // each legacy log to the `SavedVocabularyItem` minted for its matching
  // legacy saved row, below.
  const newIdByLegacyKey = new Map<string, string>();

  for (const saved of savedLexiconItems) {
    const classification = classifySavedEntrySource({
      entryId: saved.entryId,
      teacherMap,
      manualMap,
    });

    // VOC-08 Foundation A2: no real lexical source resolved. There is no
    // safe value for `term` — quarantine the row instead of fabricating
    // one, and leave it out of newIdByLegacyKey so its own review logs
    // (if any) correctly fall through to orphanedReviewLogs below rather
    // than pointing at an identity that was never minted.
    if (classification === null) {
      unresolvedSavedItems.push({
        legacyItem: saved,
        reason: `entryId "${saved.entryId}" (lessonId "${saved.lessonId}") did not resolve to a Teacher Lexicon entry or a Manual/Quick Translate selection`,
      });
      continue;
    }

    const newId = createSavedVocabularyItemId();

    savedVocabularyItems.push({
      id: newId,
      term: classification.term,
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
    unresolvedSavedItems,
  };
}
