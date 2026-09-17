import type {
  SavedVocabularyItem,
  VocabularyProvenance,
  VocabReviewLogV2,
} from "../../types/vocabularyIdentity.types";
import type { VocabReviewLog } from "../../types/readingStudy.types";
import { listSavedLexiconItems } from "./vocabPackStorage";
import { listAllVocabReviewLogs } from "./vocabReviewStorage";
import { listAllManualLexiconSelections } from "./manualLexiconStorage";
import {
  buildManualLexiconSelectionMapForClassification,
  buildTeacherLexiconMapForClassification,
} from "../../lib/vocabulary/identity/classifyVocabularySource";
import { migrateVocabularyIdentity } from "../../lib/vocabulary/identity/migrateVocabularyIdentity";
import { createDefaultLocalIdFactory } from "../../lib/vocabulary/identity/localId";

/**
 * VOC-08 Foundation A — new versioned storage for the learner-owned
 * identity model, introduced alongside the legacy keys, never replacing
 * them in this phase.
 *
 * Deliberately NOT under the `ielts-water:reading-study:*` prefix the
 * legacy keys use — continuing that prefix here would repeat, at the
 * naming level, the exact "vocabulary identity owned by Reading" framing
 * `DEC-006` exists to move away from. New keys live under a neutral
 * `ielts-water:vocabulary:*` prefix instead.
 *
 * Foundation A does NOT call `ensureVocabularyIdentityMigrated` from
 * anywhere in the live app (no bootstrap, no page effect, no storage
 * function). It exists, is exported, and is fully exercised by
 * `verify-vocabulary-identity-migration.ts` — wiring it into an actual
 * load path is Foundation B's cutover, not this one's.
 */

const SAVED_VOCABULARY_ITEMS_KEY = "ielts-water:vocabulary:saved-items";
const VOCABULARY_PROVENANCE_KEY = "ielts-water:vocabulary:provenance";
const VOCAB_REVIEW_LOGS_V2_KEY = "ielts-water:vocabulary:review-logs";
const ORPHANED_REVIEW_LOGS_KEY = "ielts-water:vocabulary:orphaned-review-logs";

/**
 * A versioned marker, not a boolean — so a later, different identity-shape
 * change can gate its own upgrade independently without conflating "is
 * identity v1 done" with any future shape. Written LAST by
 * `ensureVocabularyIdentityMigrated`, after every new array has been
 * written successfully — see that function for why this ordering is what
 * makes a crash mid-migration safe to retry.
 */
const IDENTITY_MIGRATION_VERSION_KEY =
  "ielts-water:vocabulary:identity-migration-version";
export const IDENTITY_MIGRATION_VERSION = "1";

function canUseLocalStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readStorageArray<T>(key: string): T[] {
  if (!canUseLocalStorage()) return [];

  try {
    const rawValue = window.localStorage.getItem(key);
    if (!rawValue) return [];

    const parsedValue = JSON.parse(rawValue);
    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch {
    return [];
  }
}

function writeStorageArray<T>(key: string, items: T[]) {
  if (!canUseLocalStorage()) return;
  window.localStorage.setItem(key, JSON.stringify(items));
}

export function listSavedVocabularyItems(): SavedVocabularyItem[] {
  return readStorageArray<SavedVocabularyItem>(SAVED_VOCABULARY_ITEMS_KEY);
}

export function listVocabularyProvenanceRecords(): VocabularyProvenance[] {
  return readStorageArray<VocabularyProvenance>(VOCABULARY_PROVENANCE_KEY);
}

export function listVocabReviewLogsV2(): VocabReviewLogV2[] {
  return readStorageArray<VocabReviewLogV2>(VOCAB_REVIEW_LOGS_V2_KEY);
}

/** Legacy logs whose (lessonId, entryId) matched no saved item at
 * migration time — preserved verbatim, never silently dropped. */
export function listOrphanedReviewLogs(): VocabReviewLog[] {
  return readStorageArray<VocabReviewLog>(ORPHANED_REVIEW_LOGS_KEY);
}

export function getVocabularyIdentityMigrationVersion(): string | null {
  if (!canUseLocalStorage()) return null;
  return window.localStorage.getItem(IDENTITY_MIGRATION_VERSION_KEY);
}

/**
 * One-time, idempotent migration from the legacy entryId-keyed shape to
 * the learner-owned identity model.
 *
 * Retry semantics (documented precisely, per the identity-foundation
 * plan's instruction not to overclaim determinism):
 *
 * - AFTER a successful marker write, a rerun is a strict no-op — the
 *   version check above short-circuits before any data is touched.
 * - BEFORE a successful marker write (including a retry after a crash or
 *   a partial failure), this function reads the legacy arrays fresh every
 *   time and reruns `migrateVocabularyIdentity` from scratch. Because
 *   production IDs come from `Math.random()`, a pre-marker retry is NOT
 *   guaranteed to mint the SAME ids as a previous, incomplete attempt —
 *   only functionally equivalent output (same counts, same field values).
 *   This is safe, not merely tolerated, because of three properties held
 *   together: (1) the legacy arrays are never written to by this
 *   function, so every retry starts from the same untouched source data;
 *   (2) `writeStorageArray` always fully REPLACES a key's contents, never
 *   appends, so a retry's write cannot leave a previous partial attempt's
 *   rows mixed in underneath it; (3) nothing anywhere reads the new keys
 *   until the version marker is set, so a discarded first attempt's ids
 *   were never observed or depended on by anything. A small staging
 *   snapshot (persisting the old-key -> new-id mapping partway through,
 *   so a retry could reuse the same ids) was considered and rejected: it
 *   would only matter if a retry could observe or build on a previous
 *   attempt's partial writes, and properties (1)-(3) already rule that
 *   out — adding it would be complexity with no guarantee it actually
 *   improves.
 * - No duplicate migrated rows can survive a retry, for the same reason:
 *   each attempt's four new-array writes are whole-array replacements of
 *   a fresh, complete computation, never a merge with whatever was there
 *   before.
 */
export function ensureVocabularyIdentityMigrated(): void {
  if (!canUseLocalStorage()) return;
  if (getVocabularyIdentityMigrationVersion() === IDENTITY_MIGRATION_VERSION) {
    return;
  }

  const savedLexiconItems = listSavedLexiconItems();
  const reviewLogs = listAllVocabReviewLogs();
  const manualSelections = listAllManualLexiconSelections();

  const teacherMap = buildTeacherLexiconMapForClassification();
  const manualMap =
    buildManualLexiconSelectionMapForClassification(manualSelections);

  const result = migrateVocabularyIdentity({
    savedLexiconItems,
    reviewLogs,
    teacherMap,
    manualMap,
    createSavedVocabularyItemId: createDefaultLocalIdFactory("savedvocab"),
    createProvenanceId: createDefaultLocalIdFactory("prov"),
  });

  writeStorageArray(SAVED_VOCABULARY_ITEMS_KEY, result.savedVocabularyItems);
  writeStorageArray(VOCABULARY_PROVENANCE_KEY, result.provenanceRecords);
  writeStorageArray(VOCAB_REVIEW_LOGS_V2_KEY, result.migratedReviewLogs);
  writeStorageArray(ORPHANED_REVIEW_LOGS_KEY, result.orphanedReviewLogs);

  // Written LAST, and only after every array above has been written
  // successfully — see the retry-semantics doc comment above.
  window.localStorage.setItem(
    IDENTITY_MIGRATION_VERSION_KEY,
    IDENTITY_MIGRATION_VERSION,
  );
}
