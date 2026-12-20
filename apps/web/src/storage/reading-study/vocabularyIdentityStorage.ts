import type {
  SavedVocabularyItem,
  UnresolvedLegacyVocabularyRow,
  VocabularyProvenance,
  VocabReviewLogV2,
} from "../../types/vocabularyIdentity.types";
import type {
  SavedLexiconStatus,
  VocabReviewLog,
  VocabReviewResult,
} from "../../types/readingStudy.types";
import { readLegacySavedLexiconItemsForMigration } from "./vocabPackStorage";
import { readLegacyVocabReviewLogsForMigration } from "./vocabReviewStorage";
import { listAllManualLexiconSelections } from "./manualLexiconStorage";
import {
  buildManualLexiconSelectionMapForClassification,
  buildTeacherLexiconMapForClassification,
  classifySavedEntrySource,
  type ManualLexiconSelectionMap,
  type TeacherLexiconMap,
} from "../../lib/vocabulary/identity/classifyVocabularySource";
import { migrateVocabularyIdentity } from "../../lib/vocabulary/identity/migrateVocabularyIdentity";
import { createDefaultLocalIdFactory } from "../../lib/vocabulary/identity/localId";
import { MS_PER_DAY } from "../../lib/vocabulary/reviewScheduler";
// VOC-10 Phase 3A — the one-directional edge this module -> collection
// storage, never the reverse (see vocabularyCollectionStorage.ts's own
// architecture comment). Only this one narrow cascade hook is imported.
import { removeMembershipsForSavedVocabularyItemId } from "./vocabularyCollectionStorage";

/**
 * VOC-08 Foundation A/B — versioned storage, migration, and the live
 * runtime identity resolver for the learner-owned identity model.
 *
 * Deliberately NOT under the `ielts-water:reading-study:*` prefix the
 * legacy keys use — continuing that prefix here would repeat, at the
 * naming level, the exact "vocabulary identity owned by Reading" framing
 * `DEC-006` exists to move away from. New keys live under a neutral
 * `ielts-water:vocabulary:*` prefix instead.
 *
 * Foundation B wires `ensureVocabularyIdentityMigrated` into every read/
 * write entrypoint below — `vocabPackStorage.ts`/`vocabReviewStorage.ts`'s
 * repointed public functions call into this module, which guarantees
 * migration-before-access itself, so no caller needs to remember to.
 *
 * Bootstrap boundary (recursion prevention): `ensureVocabularyIdentityMigrated`
 * reads legacy data ONLY through `readLegacySavedLexiconItemsForMigration`
 * (vocabPackStorage.ts) and `readLegacyVocabReviewLogsForMigration`
 * (vocabReviewStorage.ts) — both raw, unconditional legacy readers that
 * never invoke migration and never resolve through this module's own new
 * stores. Never the repointed `listSavedLexiconItems`/
 * `listAllVocabReviewLogs`, which now depend on migration having already
 * run — calling those here would recurse.
 *
 * This module and both storage modules above import from each other
 * (a two/three-file cycle): this module needs their bootstrap readers,
 * and they need this module's resolver/store functions. Every use on
 * every side happens inside function bodies, never at module-load time,
 * which is what makes the cycle safe under Node/webpack/Next's module
 * resolution — confirmed by a clean production build, not merely assumed.
 */

const SAVED_VOCABULARY_ITEMS_KEY = "ielts-water:vocabulary:saved-items";
const VOCABULARY_PROVENANCE_KEY = "ielts-water:vocabulary:provenance";
const VOCAB_REVIEW_LOGS_V2_KEY = "ielts-water:vocabulary:review-logs";
const ORPHANED_REVIEW_LOGS_KEY = "ielts-water:vocabulary:orphaned-review-logs";
const UNRESOLVED_SAVED_ITEMS_KEY =
  "ielts-water:vocabulary:unresolved-saved-items";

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

// Forward-declared below `ensureVocabularyIdentityMigrated` in source order,
// but every one of these read functions calls it first — so ANY caller,
// anywhere (this module's own resolver, or vocabPackStorage.ts, or
// vocabularyData.ts reading these directly), gets migration-before-access
// for free, without needing to remember to call it themselves. Safe to
// call repeatedly: post-marker, it's a single localStorage.getItem check.

export function listSavedVocabularyItems(): SavedVocabularyItem[] {
  ensureVocabularyIdentityMigrated();
  return readStorageArray<SavedVocabularyItem>(SAVED_VOCABULARY_ITEMS_KEY);
}

export function listVocabularyProvenanceRecords(): VocabularyProvenance[] {
  ensureVocabularyIdentityMigrated();
  return readStorageArray<VocabularyProvenance>(VOCABULARY_PROVENANCE_KEY);
}

export function listVocabReviewLogsV2(): VocabReviewLogV2[] {
  ensureVocabularyIdentityMigrated();
  return readStorageArray<VocabReviewLogV2>(VOCAB_REVIEW_LOGS_V2_KEY);
}

/** Legacy logs whose (lessonId, entryId) matched no saved item at
 * migration time — preserved verbatim, never silently dropped. */
export function listOrphanedReviewLogs(): VocabReviewLog[] {
  ensureVocabularyIdentityMigrated();
  return readStorageArray<VocabReviewLog>(ORPHANED_REVIEW_LOGS_KEY);
}

/**
 * VOC-08 Foundation B — legacy rows whose entryId resolved to no real
 * lexical source at migration time (see `UnresolvedLegacyVocabularyRow`'s
 * own doc comment). Written by `ensureVocabularyIdentityMigrated` below;
 * Foundation A2 computed these but never persisted them — this closes
 * that gap so the count is genuinely inspectable, per the unresolved-row
 * cutover audit's acceptance requirement (quarantine + minimal truthful
 * disclosure, never silence).
 */
export function listUnresolvedSavedVocabularyRows(): UnresolvedLegacyVocabularyRow[] {
  ensureVocabularyIdentityMigrated();
  return readStorageArray<UnresolvedLegacyVocabularyRow>(
    UNRESOLVED_SAVED_ITEMS_KEY,
  );
}

/** The inspectable count backing the unresolved-row disclosure — never
 * folded into the normal saved-vocabulary total, per the locked policy. */
export function getUnresolvedSavedVocabularyCount(): number {
  return listUnresolvedSavedVocabularyRows().length;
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

  const savedLexiconItems = readLegacySavedLexiconItemsForMigration();
  const reviewLogs = readLegacyVocabReviewLogsForMigration();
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
  writeStorageArray(UNRESOLVED_SAVED_ITEMS_KEY, result.unresolvedSavedItems);

  // Written LAST, and only after every array above has been written
  // successfully — see the retry-semantics doc comment above.
  window.localStorage.setItem(
    IDENTITY_MIGRATION_VERSION_KEY,
    IDENTITY_MIGRATION_VERSION,
  );
}

// ---------------------------------------------------------------------
// VOC-08 Foundation B (fixed post-browser-QA) — the live runtime identity
// resolver.
//
// For an ALREADY-saved reference, identity is resolved by searching the
// persisted `VocabularyProvenance` store directly — never by first
// re-classifying `entryId` against the CURRENT Teacher/Manual source maps.
// The provenance record itself is the durable source-reference bridge; it
// must resolve correctly even if the Teacher Lexicon entry, the
// ManualLexiconSelection, or the Quick Translate selection it was minted
// from has since been deleted or renamed. Matching tuple, per the locked
// resolver contract: (sourceRef === lessonId) AND (authoredContentRef ===
// entryId OR occurrenceRef === entryId) — never normalizedTerm.
//
// (Earlier version of this resolver re-derived which single ref field to
// search by classifying `entryId` first via `classifySavedEntrySource`.
// That made lookup depend on the source content/occurrence record still
// existing at lookup time — which a real delete sequence violates: the UI
// removes the ManualLexiconSelection, then asks this module to remove the
// matching SavedVocabularyItem, by which point classification can no
// longer see it. The fix is this direct provenance search, not reordering
// the UI's two calls — reordering would only have papered over the same
// underlying temporal coupling for one caller.)
//
// Classification (`classifySavedEntrySource`) is still needed, but ONLY
// on the create side: when no existing provenance matches, a NEW save has
// to classify the source to know its sourceKind/term before minting an
// identity. See `resolveOrCreateSavedVocabularyItemId` below.
// ---------------------------------------------------------------------

function findProvenanceMatchesByReference(
  entryId: string,
  lessonId: string,
): VocabularyProvenance[] {
  return listVocabularyProvenanceRecords().filter(
    (provenance) =>
      provenance.sourceRef === lessonId &&
      (provenance.authoredContentRef === entryId ||
        provenance.occurrenceRef === entryId),
  );
}

/**
 * More than one provenance record matching the same tuple should be
 * structurally impossible if create-only-when-absent is always honored —
 * if it ever happens, it is a genuine identity-integrity anomaly, never a
 * normal state. Surfaced via console.warn (the only "explicit" surface
 * available in a purely client-side, no-error-reporting-infra app at this
 * stage) rather than silently picking a match as if nothing were wrong.
 * The first match is still used deterministically, so the caller never
 * crashes over it.
 */
function warnOnAmbiguousProvenanceMatch(
  entryId: string,
  lessonId: string,
  matches: VocabularyProvenance[],
): void {
  if (matches.length <= 1) return;

  console.warn(
    `[vocabulary identity] ambiguous provenance match: entryId="${entryId}" lessonId="${lessonId}" matched ${matches.length} provenance records (expected at most 1). Using the first deterministically. This indicates a real identity-integrity anomaly, not an expected state.`,
  );
}

function buildClassificationMaps(): {
  teacherMap: TeacherLexiconMap;
  manualMap: ManualLexiconSelectionMap;
} {
  return {
    teacherMap: buildTeacherLexiconMapForClassification(),
    manualMap: buildManualLexiconSelectionMapForClassification(
      listAllManualLexiconSelections(),
    ),
  };
}

/**
 * Lookup-only: resolves an existing learner-owned identity for a source
 * reference, never creates one. Used by remove/update/review-grade/quiz —
 * every mutation that acts on an ALREADY-saved item. Zero matches is a
 * controlled no-match (`null`), never fabricated identity.
 *
 * Searches persisted provenance directly (see the section comment above)
 * — does not require the Teacher Lexicon entry, ManualLexiconSelection, or
 * Quick Translate selection this provenance was minted from to still
 * exist.
 */
export function resolveSavedVocabularyItemId({
  entryId,
  lessonId,
}: {
  entryId: string;
  lessonId: string;
}): string | null {
  ensureVocabularyIdentityMigrated();

  const matches = findProvenanceMatchesByReference(entryId, lessonId);

  if (matches.length === 0) return null;

  warnOnAmbiguousProvenanceMatch(entryId, lessonId, matches);
  return matches[0].savedVocabularyItemId;
}

/**
 * The identity an update to an already-saved word must be written against.
 *
 * A caller that holds `savedVocabularyItemId` is taken at its word: that id
 * is used directly, and `null` is returned if the word no longer exists.
 * It never falls back to a source lookup, because for words brought down
 * from the account and words saved from a wrong answer
 * `UnifiedVocabularyItem.id` is the saved id, not a source reference, so the
 * lookup cannot find them. Only a caller that knows nothing but the source
 * reference (the quiz inside a lesson) is resolved through provenance.
 */
export type SavedVocabularyItemReference = {
  savedVocabularyItemId?: string;
  entryId: string;
  lessonId: string;
};

export function resolveSavedVocabularyItemForUpdate({
  savedVocabularyItemId,
  entryId,
  lessonId,
}: SavedVocabularyItemReference): string | null {
  if (savedVocabularyItemId === undefined) {
    return resolveSavedVocabularyItemId({ entryId, lessonId });
  }

  return listSavedVocabularyItems().some(
    (item) => item.id === savedVocabularyItemId,
  )
    ? savedVocabularyItemId
    : null;
}

/**
 * Resolve-or-create: the save-path resolver. Reuses an existing learner-
 * owned identity if this exact source occurrence/content reference was
 * already saved; otherwise mints exactly one new `SavedVocabularyItem` +
 * `VocabularyProvenance` pair. Never searches or merges by
 * `normalizedTerm`. Never copies `entryId`/`lessonId` into the learner-
 * owned id field — `newId` always comes from the same local id factory
 * the migration core uses.
 *
 * Lookup-first, same as `resolveSavedVocabularyItemId`: checks persisted
 * provenance directly before ever classifying anything, so a re-save
 * resolves the existing identity even if this reference's classification
 * would otherwise be ambiguous or stale. Classification only runs when no
 * existing provenance matches — it is needed there to decide the new
 * item's sourceKind/term, which nothing else can supply for a genuinely
 * new save.
 *
 * A classification failure on the create path (entryId resolves to
 * neither a Teacher Lexicon entry nor a Manual/Quick Translate selection)
 * throws rather than fabricating identity — every real save call site
 * already holds a freshly-resolved real object before calling this, so
 * this should never actually happen; if it does, that is a caller bug
 * worth surfacing loudly, not a legitimate "unresolved" case (which is
 * what Foundation A2's quarantine handles for pre-existing legacy data,
 * not new saves).
 *
 * VOC-10 New != Due V1 — a genuinely new mint (the branch below, never
 * the early-return-on-existing-match branch above) seeds `nextReviewAt`
 * one day past `createdAt`, from the SAME captured instant, so a freshly
 * saved word is never immediately due. This is deliberately the only
 * place this policy lives: reopening an already-saved item, editing a
 * note, toggling Favorite, and reloading all go through different
 * functions that never reach this branch, so none of them can postpone
 * or reset it; a delete removes the provenance this branch's early-return
 * matches against, so a later re-save is a genuinely new mint here again,
 * with its own fresh delay. `now` is optional and internal-only — real
 * callers never pass it; it exists so verifiers can inject a fixed
 * instant instead of racing the wall clock.
 */
export function resolveOrCreateSavedVocabularyItemId({
  entryId,
  lessonId,
  now: injectedNow,
}: {
  entryId: string;
  lessonId: string;
  now?: Date;
}): string {
  ensureVocabularyIdentityMigrated();

  const existingMatches = findProvenanceMatchesByReference(entryId, lessonId);
  if (existingMatches.length > 0) {
    warnOnAmbiguousProvenanceMatch(entryId, lessonId, existingMatches);
    return existingMatches[0].savedVocabularyItemId;
  }

  const { teacherMap, manualMap } = buildClassificationMaps();
  const classification = classifySavedEntrySource({
    entryId,
    teacherMap,
    manualMap,
  });

  if (classification === null) {
    throw new Error(
      `[vocabulary identity] cannot save entryId="${entryId}" (lessonId="${lessonId}") — it does not resolve to a Teacher Lexicon entry or a Manual/Quick Translate selection. Every save call site should already hold a real, freshly-resolved object; this indicates a caller bug, not a legitimate unresolved-row case.`,
    );
  }

  const nowDate = injectedNow ?? new Date();
  const now = nowDate.toISOString();
  const newId = createDefaultLocalIdFactory("savedvocab")();

  const newItem: SavedVocabularyItem = {
    id: newId,
    term: classification.term,
    normalizedTerm: classification.normalizedTerm,
    status: "new",
    difficulty: 3,
    reviewCount: 0,
    correctCount: 0,
    wrongCount: 0,
    createdAt: now,
    // New != Due V1: never immediately due. The existing SRS scheduler
    // takes over unchanged from the first real grade onward (see
    // getSchedulingState's own lastReviewedAt-gated fallback — this seed
    // is never mistaken for a completed interval).
    nextReviewAt: new Date(nowDate.getTime() + MS_PER_DAY).toISOString(),
  };

  const newProvenance: VocabularyProvenance = {
    id: createDefaultLocalIdFactory("prov")(),
    savedVocabularyItemId: newId,
    skill: "reading",
    sourceRef: lessonId,
    sourceKind: classification.sourceKind,
    authoredContentRef: classification.authoredContentRef,
    occurrenceRef: classification.occurrenceRef,
    encounteredAt: now,
  };

  writeStorageArray(SAVED_VOCABULARY_ITEMS_KEY, [
    ...listSavedVocabularyItems(),
    newItem,
  ]);
  writeStorageArray(VOCABULARY_PROVENANCE_KEY, [
    ...listVocabularyProvenanceRecords(),
    newProvenance,
  ]);

  return newId;
}

/**
 * Removes a learner-owned item, its provenance record(s), and — VOC-10
 * Phase 3A — every Collection's membership row for it. Review logs for
 * this id are deliberately left in place, now orphaned from any live
 * identity — this matches the legacy `removeSavedLexiconItem`'s own
 * behavior (it never cascaded to `VocabReviewLog` either), and review
 * logs are history, not live join state, unlike Collection memberships.
 * See the unresolved-row/delete-then-re-save findings: a later re-save of
 * the same source reference mints a genuinely NEW identity (found no
 * provenance to match), so neither review logs nor Collection
 * memberships ever silently reattach to it.
 *
 * The Collection-membership cascade is part of THIS canonical deletion
 * path, not a separate UI-only cleanup call — every caller of this
 * function gets it automatically, the same way every caller already gets
 * the provenance cascade above.
 */
export function removeSavedVocabularyItemById(
  savedVocabularyItemId: string,
): void {
  ensureVocabularyIdentityMigrated();

  writeStorageArray(
    SAVED_VOCABULARY_ITEMS_KEY,
    listSavedVocabularyItems().filter(
      (item) => item.id !== savedVocabularyItemId,
    ),
  );
  writeStorageArray(
    VOCABULARY_PROVENANCE_KEY,
    listVocabularyProvenanceRecords().filter(
      (provenance) => provenance.savedVocabularyItemId !== savedVocabularyItemId,
    ),
  );
  removeMembershipsForSavedVocabularyItemId(savedVocabularyItemId);
}

/** Patches the learner-owned fields of a saved item (status, personal
 * note, favorite) by id. Does nothing if no matching item exists. */
export function updateSavedVocabularyItemFieldsById(
  savedVocabularyItemId: string,
  {
    status,
    userNote,
    isFavorite,
  }: {
    status?: SavedLexiconStatus;
    userNote?: string;
    isFavorite?: boolean;
  },
): void {
  ensureVocabularyIdentityMigrated();

  writeStorageArray(
    SAVED_VOCABULARY_ITEMS_KEY,
    listSavedVocabularyItems().map((item) => {
      if (item.id !== savedVocabularyItemId) return item;

      return {
        ...item,
        ...(status === undefined ? {} : { status }),
        ...(userNote === undefined ? {} : { userNote }),
        ...(isFavorite === undefined ? {} : { isFavorite }),
      };
    }),
  );
}

/**
 * VOC-10 Phase 1B — the one operation Favorites needs, narrowed to exactly
 * that: flips `isFavorite` on a learner-owned item by its own id, through
 * the same patch path every other learner-owned field already goes
 * through. `isFavorite` is always passed as a defined boolean here (never
 * `undefined`), so this can express both favorite (`true`) and unfavorite
 * (`false`) — unlike `status`/`userNote` above, which can only be set, not
 * explicitly cleared, through the shared merge pattern.
 *
 * Deliberately keyed on `savedVocabularyItemId` only, never on `entryId`/
 * `lessonId`/`term`/`normalizedTerm` — there is no source-ref resolution
 * step here at all, unlike `vocabPackStorage.ts`'s legacy-shaped wrappers.
 */
export function setSavedVocabularyItemFavoriteById(
  savedVocabularyItemId: string,
  isFavorite: boolean,
): void {
  updateSavedVocabularyItemFieldsById(savedVocabularyItemId, { isFavorite });
}

/**
 * Applies one graded review's schedule outcome to a learner-owned item by
 * id — the exact math `applySavedLexiconItemReviewSchedule` used to apply
 * by compound legacy identity, unchanged, just re-targeted. The scheduler
 * itself (`computeNextSchedule`) is not touched by this function at all;
 * it only writes an already-computed outcome.
 */
export function applyReviewScheduleById(
  savedVocabularyItemId: string,
  {
    result,
    status,
    difficulty,
    nextReviewAt,
    reviewIntervalDays,
    reviewedAt,
  }: {
    result: VocabReviewResult;
    status: SavedLexiconStatus;
    difficulty: 1 | 2 | 3 | 4 | 5;
    nextReviewAt: string;
    reviewIntervalDays: number;
    reviewedAt: string;
  },
): void {
  ensureVocabularyIdentityMigrated();

  writeStorageArray(
    SAVED_VOCABULARY_ITEMS_KEY,
    listSavedVocabularyItems().map((item) => {
      if (item.id !== savedVocabularyItemId) return item;

      return {
        ...item,
        reviewCount: item.reviewCount + 1,
        correctCount:
          result === "forgot" ? item.correctCount : item.correctCount + 1,
        wrongCount: result === "forgot" ? item.wrongCount + 1 : item.wrongCount,
        lastReviewedAt: reviewedAt,
        nextReviewAt,
        reviewIntervalDays,
        difficulty,
        status,
      };
    }),
  );
}

/** Appends one review-log entry keyed by the learner-owned identity. */
export function appendVocabReviewLogV2(log: VocabReviewLogV2): void {
  ensureVocabularyIdentityMigrated();
  writeStorageArray(VOCAB_REVIEW_LOGS_V2_KEY, [...listVocabReviewLogsV2(), log]);
}

/** Takes back one log entry whose schedule could not be written. History is
 * otherwise append-only. */
export function removeVocabReviewLogV2ById(logId: string): void {
  writeStorageArray(
    VOCAB_REVIEW_LOGS_V2_KEY,
    listVocabReviewLogsV2().filter((log) => log.id !== logId),
  );
}

/** Every review-log entry for one learner-owned item — the
 * savedVocabularyItemId-keyed counterpart to the legacy
 * listVocabReviewLogsByEntry. No live caller yet on this branch (nothing
 * calls the legacy equivalent either), kept as the identity model's own
 * complete read surface. */
export function listVocabReviewLogsBySavedVocabularyItemId(
  savedVocabularyItemId: string,
): VocabReviewLogV2[] {
  return listVocabReviewLogsV2().filter(
    (log) => log.savedVocabularyItemId === savedVocabularyItemId,
  );
}

/**
 * VOC-04 (V5-08) / VOC-11 — adds one learner-owned item with its first
 * provenance record, keeping the id it was given: a word brought down from
 * the account keeps the identity it has on every other device, and a word
 * saved from a wrong answer gets a freshly minted one. Does nothing (and
 * returns false) if an item with that id already exists — never merges.
 */
export function insertSavedVocabularyItem(
  item: SavedVocabularyItem,
  provenance: Omit<VocabularyProvenance, "id" | "savedVocabularyItemId">,
): boolean {
  ensureVocabularyIdentityMigrated();
  const items = listSavedVocabularyItems();
  if (items.some((existing) => existing.id === item.id)) return false;

  writeStorageArray(SAVED_VOCABULARY_ITEMS_KEY, [...items, item]);
  writeStorageArray(VOCABULARY_PROVENANCE_KEY, [
    ...listVocabularyProvenanceRecords(),
    {
      ...provenance,
      id: createDefaultLocalIdFactory("prov")(),
      savedVocabularyItemId: item.id,
    },
  ]);
  return true;
}

/** Mints a new learner-owned item id, the same shape every other save uses. */
export function createSavedVocabularyItemId(): string {
  return createDefaultLocalIdFactory("savedvocab")();
}

/**
 * VOC-04 (V5-08) — overwrites an item's review state with the state the
 * account holds, after the two have been reconciled. Unlike
 * `applyReviewScheduleById` this does not count a review: the reviews it
 * reflects were already counted where they happened.
 */
export function replaceReviewStateById(
  savedVocabularyItemId: string,
  state: Pick<
    SavedVocabularyItem,
    | "status"
    | "difficulty"
    | "reviewCount"
    | "correctCount"
    | "wrongCount"
    | "lastReviewedAt"
    | "nextReviewAt"
    | "reviewIntervalDays"
    | "isFavorite"
  >,
): void {
  ensureVocabularyIdentityMigrated();
  writeStorageArray(
    SAVED_VOCABULARY_ITEMS_KEY,
    listSavedVocabularyItems().map((item) =>
      item.id === savedVocabularyItemId ? { ...item, ...state } : item,
    ),
  );
}
