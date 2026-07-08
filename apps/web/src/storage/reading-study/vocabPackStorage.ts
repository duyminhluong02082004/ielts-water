import type {
  SavedLexiconItem,
  UserVocabPack,
} from "../../types/readingStudy.types";

const VOCAB_PACKS_STORAGE_KEY = "ielts-water:reading-study:vocab-packs";
const SAVED_LEXICON_ITEMS_STORAGE_KEY =
  "ielts-water:reading-study:saved-lexicon-items";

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

export function saveLexiconItemsFromPack(pack: UserVocabPack) {
  const now = new Date().toISOString();
  const existingItems = listSavedLexiconItems();
  const existingItemMap = new Map(
    existingItems.map((item) => [item.entryId, item]),
  );

  for (const entryId of pack.entryIds) {
    const existingItem = existingItemMap.get(entryId);

    if (existingItem) {
      existingItemMap.set(entryId, {
        ...existingItem,
        lessonId: existingItem.lessonId || pack.lessonId,
        savedFromPackIds: uniqueStrings([
          ...existingItem.savedFromPackIds,
          pack.id,
        ]),
      });

      continue;
    }

    existingItemMap.set(entryId, {
      entryId,
      lessonId: pack.lessonId,

      savedAt: now,
      savedFromPackIds: [pack.id],

      status: "new",
      difficulty: 3,

      reviewCount: 0,
      correctCount: 0,
      wrongCount: 0,
    });
  }

  writeStorageArray(
    SAVED_LEXICON_ITEMS_STORAGE_KEY,
    Array.from(existingItemMap.values()),
  );
}

export function saveUserVocabPackWithLexiconItems(pack: UserVocabPack) {
  const savedPack = saveUserVocabPack(pack);

  saveLexiconItemsFromPack(savedPack);

  return savedPack;
}