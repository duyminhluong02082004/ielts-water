import type {
  SavedLexiconItem,
  SavedLexiconStatus,
  UserVocabPack,
  VocabReviewResult,
} from "../../types/readingStudy.types";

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

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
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

export function listSavedLexiconItems() {
  return readStorageArray<SavedLexiconItem>(SAVED_LEXICON_ITEMS_STORAGE_KEY);
}

export function listSavedLexiconItemsByLesson(lessonId: string) {
  return listSavedLexiconItems().filter((item) => item.lessonId === lessonId);
}

export function getSavedLexiconItem(entryId: string) {
  return (
    listSavedLexiconItems().find((item) => item.entryId === entryId) ?? null
  );
}

function upsertSavedLexiconItemInMap({
  itemMap,
  entryId,
  lessonId,
  packId,
  now,
}: {
  itemMap: Map<string, SavedLexiconItem>;
  entryId: string;
  lessonId: string;
  packId?: string;
  now: string;
}) {
  const existingItem = itemMap.get(entryId);

  if (existingItem) {
    itemMap.set(entryId, {
      ...existingItem,
      lessonId: existingItem.lessonId || lessonId,
      savedFromPackIds: packId
        ? uniqueStrings([...existingItem.savedFromPackIds, packId])
        : existingItem.savedFromPackIds,
    });

    return;
  }

  itemMap.set(entryId, {
    entryId,
    lessonId,

    savedAt: now,
    savedFromPackIds: packId ? [packId] : [],

    status: "new",
    difficulty: 3,

    reviewCount: 0,
    correctCount: 0,
    wrongCount: 0,
  });
}

export function saveLexiconItemsFromPack(pack: UserVocabPack) {
  const now = new Date().toISOString();
  const itemMap = new Map(
    listSavedLexiconItems().map((item) => [item.entryId, item]),
  );

  for (const entryId of pack.entryIds) {
    upsertSavedLexiconItemInMap({
      itemMap,
      entryId,
      lessonId: pack.lessonId,
      packId: pack.id,
      now,
    });
  }

  writeStorageArray(SAVED_LEXICON_ITEMS_STORAGE_KEY, Array.from(itemMap.values()));
}

/** Bookmarks a single lexicon entry to My Lexicon, independent of any pack. */
export function upsertSavedLexiconItem({
  entryId,
  lessonId,
}: {
  entryId: string;
  lessonId: string;
}) {
  const now = new Date().toISOString();
  const itemMap = new Map(
    listSavedLexiconItems().map((item) => [item.entryId, item]),
  );

  upsertSavedLexiconItemInMap({ itemMap, entryId, lessonId, now });

  writeStorageArray(SAVED_LEXICON_ITEMS_STORAGE_KEY, Array.from(itemMap.values()));

  return itemMap.get(entryId) as SavedLexiconItem;
}

export function removeSavedLexiconItem(entryId: string) {
  writeStorageArray(
    SAVED_LEXICON_ITEMS_STORAGE_KEY,
    listSavedLexiconItems().filter((item) => item.entryId !== entryId),
  );
}

/**
 * Matches on (lessonId, entryId) rather than entryId alone — entryId isn't
 * guaranteed unique once a future global quiz can review items saved from
 * more than one lesson. Does nothing if no matching item exists.
 */
export function recordSavedLexiconItemReviewResult({
  lessonId,
  entryId,
  result,
}: {
  lessonId: string;
  entryId: string;
  result: VocabReviewResult;
}) {
  const now = new Date().toISOString();

  writeStorageArray(
    SAVED_LEXICON_ITEMS_STORAGE_KEY,
    listSavedLexiconItems().map((item) => {
      if (item.entryId !== entryId || item.lessonId !== lessonId) return item;

      return {
        ...item,
        reviewCount: item.reviewCount + 1,
        correctCount:
          result === "correct" ? item.correctCount + 1 : item.correctCount,
        wrongCount: result === "wrong" ? item.wrongCount + 1 : item.wrongCount,
        lastReviewedAt: now,
      };
    }),
  );
}

/**
 * Writes the scheduling fields the Vocabulary Review Queue (VOC-02) owns.
 * Separate from `recordSavedLexiconItemReviewResult` on purpose: the existing
 * quiz only tracks accuracy and must keep behaving exactly as before, while a
 * queue grade also moves the word's due date, ease and status.
 */
export function applySavedLexiconItemReviewSchedule({
  lessonId,
  entryId,
  result,
  status,
  difficulty,
  nextReviewAt,
  reviewIntervalDays,
  reviewedAt,
}: {
  lessonId: string;
  entryId: string;
  result: VocabReviewResult;
  status: SavedLexiconStatus;
  difficulty: 1 | 2 | 3 | 4 | 5;
  nextReviewAt: string;
  reviewIntervalDays: number;
  reviewedAt: string;
}) {
  writeStorageArray(
    SAVED_LEXICON_ITEMS_STORAGE_KEY,
    listSavedLexiconItems().map((item) => {
      if (item.entryId !== entryId || item.lessonId !== lessonId) return item;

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

/**
 * Patches the learner-owned fields of a saved item (status, personal note)
 * through the canonical storage path, so callers never re-derive the storage
 * key or hand-roll a read/modify/write. Matches on (lessonId, entryId) like
 * the review writers above; does nothing if no matching item exists.
 */
export function updateSavedLexiconItemFields({
  lessonId,
  entryId,
  status,
  userNote,
}: {
  lessonId: string;
  entryId: string;
  status?: SavedLexiconStatus;
  userNote?: string;
}) {
  writeStorageArray(
    SAVED_LEXICON_ITEMS_STORAGE_KEY,
    listSavedLexiconItems().map((item) => {
      if (item.entryId !== entryId || item.lessonId !== lessonId) return item;

      return {
        ...item,
        ...(status === undefined ? {} : { status }),
        ...(userNote === undefined ? {} : { userNote }),
      };
    }),
  );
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