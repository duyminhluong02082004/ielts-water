import type {
  SavedLexiconItem,
  SavedLexiconStatus,
  UserVocabPack,
} from "../../types/readingStudy.types";
import type { VocabularyProvenance } from "../../types/vocabularyIdentity.types";
import {
  ensureVocabularyIdentityMigrated,
  listSavedVocabularyItems,
  listVocabularyProvenanceRecords,
  removeSavedVocabularyItemById,
  resolveOrCreateSavedVocabularyItemId,
  resolveSavedVocabularyItemForUpdate,
  resolveSavedVocabularyItemId,
  setSavedVocabularyItemFavoriteById,
  updateSavedVocabularyItemFieldsById,
  type SavedVocabularyItemReference,
} from "./vocabularyIdentityStorage";

/**
 * VOC-08 Foundation B — this file and vocabularyIdentityStorage.ts import
 * from each other (a two-file cycle): this module needs the identity
 * module's resolver/store to serve legacy-shaped reads and writes, and the
 * identity module needs this module's `readLegacySavedLexiconItemsForMigration`
 * to bootstrap its one-time migration. Both directions are used only
 * inside function bodies, never at module-load time, which is what makes
 * this safe under Node/webpack/Next's module resolution — neither module
 * needs the other's binding to exist until a function actually runs, long
 * after both modules have finished loading. The alternative (duplicating
 * either module's storage-key knowledge into the other, or collapsing them
 * into one file) was rejected: the former was explicitly ruled out for
 * Foundation B, the latter would blur "who owns the legacy key" versus
 * "who owns the identity boundary."
 */

const VOCAB_PACKS_STORAGE_KEY = "ielts-water:reading-study:vocab-packs";
const SAVED_LEXICON_ITEMS_STORAGE_KEY =
  "ielts-water:reading-study:saved-lexicon-items";
const LEXICON_PROMPT_DISMISSED_LESSONS_KEY =
  "ielts-water:reading-study:lexicon-prompt-dismissed-lessons";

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

function sortPacksByNewestFirst(packs: UserVocabPack[]) {
  return [...packs].sort((firstPack, secondPack) => {
    return (
      new Date(secondPack.createdAt).getTime() -
      new Date(firstPack.createdAt).getTime()
    );
  });
}

function createEntryIdSet(entryIds: string[]) {
  return new Set(entryIds);
}

function hasSameEntryIds(firstEntryIds: string[], secondEntryIds: string[]) {
  if (firstEntryIds.length !== secondEntryIds.length) return false;

  const secondEntryIdSet = createEntryIdSet(secondEntryIds);

  return firstEntryIds.every((entryId) => secondEntryIdSet.has(entryId));
}

export function listUserVocabPacks() {
  return sortPacksByNewestFirst(
    readStorageArray<UserVocabPack>(VOCAB_PACKS_STORAGE_KEY),
  );
}

export function listUserVocabPacksByLesson(lessonId: string) {
  return listUserVocabPacks().filter((pack) => pack.lessonId === lessonId);
}

export function getUserVocabPack(packId: string) {
  return listUserVocabPacks().find((pack) => pack.id === packId) ?? null;
}

export function findMatchingUserVocabPack({
  lessonId,
  packLevel,
  entryIds,
}: {
  lessonId: string;
  packLevel: UserVocabPack["packLevel"];
  entryIds: string[];
}) {
  return (
    listUserVocabPacks().find(
      (pack) =>
        pack.lessonId === lessonId &&
        pack.packLevel === packLevel &&
        hasSameEntryIds(pack.entryIds, entryIds),
    ) ?? null
  );
}

export function saveUserVocabPack(pack: UserVocabPack) {
  const existingPacks = listUserVocabPacks();

  const nextPacks = [
    pack,
    ...existingPacks.filter((existingPack) => existingPack.id !== pack.id),
  ];

  writeStorageArray(VOCAB_PACKS_STORAGE_KEY, nextPacks);

  return pack;
}

export function deleteUserVocabPack(packId: string) {
  const existingPacks = listUserVocabPacks();

  writeStorageArray(
    VOCAB_PACKS_STORAGE_KEY,
    existingPacks.filter((pack) => pack.id !== packId),
  );
}

/**
 * VOC-08 Foundation B — legacy bootstrap reader. Always reads the raw
 * legacy shape, never invokes migration, never resolves through the new
 * identity stores. This is the ONLY function the identity migration
 * orchestration (vocabularyIdentityStorage.ts) is allowed to call for
 * legacy saved-item data — never `listSavedLexiconItems` below, which is
 * itself repointed to the new identity model post-cutover. Calling the
 * repointed function here instead would recurse: migration -> read via
 * the repointed reader -> which triggers migration again -> ... This
 * function's own body must never change to read anything but
 * SAVED_LEXICON_ITEMS_STORAGE_KEY directly. Not intended for any other
 * caller — this module remains the sole owner of that key.
 */
export function readLegacySavedLexiconItemsForMigration(): SavedLexiconItem[] {
  return readStorageArray<SavedLexiconItem>(SAVED_LEXICON_ITEMS_STORAGE_KEY);
}

/**
 * VOC-08 Foundation B — repointed to the learner-owned identity model.
 * Legacy-shaped VIEW only: every saved item is now a `SavedVocabularyItem`
 * + `VocabularyProvenance` pair under the hood (see
 * vocabularyIdentityStorage.ts); this projects that pair back into the
 * `SavedLexiconItem` shape existing UI call sites still expect
 * (`.entryId`/`.lessonId` reconstructed from the provenance record's
 * source-specific reference). This projection is a read-only view, never
 * written back — nothing here is the source of truth again.
 */
export function listSavedLexiconItems(): SavedLexiconItem[] {
  ensureVocabularyIdentityMigrated();

  const provenanceBySavedId = new Map<string, VocabularyProvenance>();
  for (const provenance of listVocabularyProvenanceRecords()) {
    // Foundation A/B scope: exactly one provenance per saved item (only
    // Reading exists). The first one wins if that ever changes, rather
    // than silently overwriting — not a decision this cutover needs to
    // make for a second provenance record.
    if (!provenanceBySavedId.has(provenance.savedVocabularyItemId)) {
      provenanceBySavedId.set(provenance.savedVocabularyItemId, provenance);
    }
  }

  const projected: SavedLexiconItem[] = [];
  for (const item of listSavedVocabularyItems()) {
    const provenance = provenanceBySavedId.get(item.id);
    if (!provenance) continue; // should not happen; skip rather than fabricate a source.

    const entryId = provenance.authoredContentRef ?? provenance.occurrenceRef;
    if (!entryId) continue;

    projected.push({
      entryId,
      lessonId: provenance.sourceRef,
      savedAt: item.createdAt,
      savedFromPackIds: [],
      status: item.status,
      difficulty: item.difficulty,
      reviewCount: item.reviewCount,
      correctCount: item.correctCount,
      wrongCount: item.wrongCount,
      lastReviewedAt: item.lastReviewedAt,
      nextReviewAt: item.nextReviewAt,
      reviewIntervalDays: item.reviewIntervalDays,
      userNote: item.userNote,
    });
  }

  return projected;
}

export function listSavedLexiconItemsByLesson(lessonId: string) {
  return listSavedLexiconItems().filter((item) => item.lessonId === lessonId);
}

export function getSavedLexiconItem(entryId: string) {
  return (
    listSavedLexiconItems().find((item) => item.entryId === entryId) ?? null
  );
}

/**
 * VOC-08 Foundation B — repointed. Bulk-resolves-or-creates one learner-
 * owned identity per entryId, reusing the exact same resolver a single
 * save uses. `savedFromPackIds` bookkeeping is dropped here (confirmed
 * unread by any UI — it was never learner-visible) rather than carried
 * forward as a field `SavedVocabularyItem` has no place for.
 */
export function saveLexiconItemsFromPack(pack: UserVocabPack) {
  for (const entryId of pack.entryIds) {
    resolveOrCreateSavedVocabularyItemId({ entryId, lessonId: pack.lessonId });
  }
}

/**
 * Bookmarks a single lexicon entry to My Lexicon, independent of any pack.
 *
 * VOC-08 Foundation B — repointed. Resolves existing provenance
 * (sourceRef + authoredContentRef/occurrenceRef, per source kind) or mints
 * a new learner-owned `SavedVocabularyItem` + `VocabularyProvenance` pair.
 * Never copies `entryId` into the learner-owned id field. Return value
 * confirmed unused by every call site — no legacy-shaped projection
 * constructed here.
 */
export function upsertSavedLexiconItem({
  entryId,
  lessonId,
}: {
  entryId: string;
  lessonId: string;
}): void {
  resolveOrCreateSavedVocabularyItemId({ entryId, lessonId });
}

/**
 * VOC-08 Foundation B — signature tightened from `(entryId: string)` to
 * `(entryId, lessonId)`. Every one of the ~9 existing call sites already
 * had `lessonId` in scope (each sits beside an `upsertSavedLexiconItem
 * ({ entryId, lessonId })` call using the same variable) — this was
 * never a caller-availability problem, only a signature that hadn't
 * needed it under the old entryId-is-the-key model. Kept entryId-only
 * would force the resolver to search every source-kind's ref field
 * across every lesson for a bare entryId — exactly the ambiguity the
 * identity audit already found real (Teacher Lexicon ids are
 * convention-unique, not structurally guaranteed unique across lessons).
 * Resolves lookup-only (never creates) — removing something that was
 * never resolvable is a safe no-op, matching the legacy filter's own
 * behavior on a non-existent entryId.
 */
export function removeSavedLexiconItem({
  entryId,
  lessonId,
}: {
  entryId: string;
  lessonId: string;
}): void {
  const savedVocabularyItemId = resolveSavedVocabularyItemId({
    entryId,
    lessonId,
  });
  if (savedVocabularyItemId === null) return;

  removeSavedVocabularyItemById(savedVocabularyItemId);
}

/**
 * Patches the learner-owned fields of a saved item (status, personal note).
 *
 * Patches by the learner-owned id: the one the caller passes, or the one its
 * source reference resolves to (lookup-only, never creates). Returns whether
 * the change was stored — false when no matching item exists or the browser
 * refused the write.
 */
export function updateSavedLexiconItemFields({
  savedVocabularyItemId: knownId,
  lessonId,
  entryId,
  status,
  userNote,
}: SavedVocabularyItemReference & {
  status?: SavedLexiconStatus;
  userNote?: string;
}): boolean {
  const savedVocabularyItemId = resolveSavedVocabularyItemForUpdate({
    savedVocabularyItemId: knownId,
    entryId,
    lessonId,
  });
  if (savedVocabularyItemId === null) return false;

  try {
    updateSavedVocabularyItemFieldsById(savedVocabularyItemId, {
      status,
      userNote,
    });
    return true;
  } catch {
    return false; // storage full or blocked
  }
}

/**
 * VOC-10 Phase 1B — the UI-facing Favorites mutation. Unlike every other
 * function in this file, it takes `savedVocabularyItemId` directly rather
 * than resolving one from `(entryId, lessonId)` — Favorites has no
 * source-ref concept to resolve through, so there is nothing to look up.
 * A thin pass-through to the identity module's own narrow operation, kept
 * here only so UI code never imports `vocabularyIdentityStorage.ts`
 * directly, matching every other call in this file.
 */
export function setVocabularyItemFavorite(
  savedVocabularyItemId: string,
  isFavorite: boolean,
): void {
  setSavedVocabularyItemFavoriteById(savedVocabularyItemId, isFavorite);
}

export function saveUserVocabPackWithLexiconItems(pack: UserVocabPack) {
  const savedPack = saveUserVocabPack(pack);

  saveLexiconItemsFromPack(savedPack);

  return savedPack;
}

/**
 * Whether the learner has already dismissed ("Not now") the lesson vocab
 * save prompt for this lesson — a deliberate choice, distinct from just
 * closing the prompt without deciding.
 */
export function hasLexiconPromptBeenDismissed(lessonId: string) {
  return readStorageArray<string>(LEXICON_PROMPT_DISMISSED_LESSONS_KEY).includes(
    lessonId,
  );
}

export function dismissLexiconPromptForLesson(lessonId: string) {
  const dismissedLessonIds = readStorageArray<string>(
    LEXICON_PROMPT_DISMISSED_LESSONS_KEY,
  );

  if (dismissedLessonIds.includes(lessonId)) return;

  writeStorageArray(LEXICON_PROMPT_DISMISSED_LESSONS_KEY, [
    ...dismissedLessonIds,
    lessonId,
  ]);
}