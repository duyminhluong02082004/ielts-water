import type {
  SavedLexiconItem,
  SavedLexiconStatus,
} from "../types/readingStudy.types";

const STORAGE_KEY = "ielts-water:saved-lexicon";

function isClient(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readStorage(): SavedLexiconItem[] {
  if (!isClient()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error("[savedLexicon.storage] Error reading from localStorage:", err);
    return [];
  }
}

function writeStorage(items: SavedLexiconItem[]): void {
  if (!isClient()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("ielts-water:storage-updated"));
  } catch (err) {
    console.error("[savedLexicon.storage] Error writing to localStorage:", err);
  }
}

export function getSavedLexicon(lessonId?: string): SavedLexiconItem[] {
  const items = readStorage();
  if (!lessonId) return items;
  return items.filter((item) => item.lessonId === lessonId);
}

export function saveLexiconEntry(
  item: Omit<SavedLexiconItem, "savedAt" | "reviewCount" | "correctCount" | "wrongCount">
): SavedLexiconItem {
  const items = readStorage();
  const index = items.findIndex(
    (existing) => existing.entryId === item.entryId && existing.lessonId === item.lessonId
  );

  const now = new Date().toISOString();

  let savedItem: SavedLexiconItem;

  if (index >= 0) {
    const existing = items[index];
    const combinedPacks = Array.from(
      new Set([...existing.savedFromPackIds, ...item.savedFromPackIds])
    );

    savedItem = {
      ...existing,
      ...item,
      savedFromPackIds: combinedPacks,
    };
    items[index] = savedItem;
  } else {
    savedItem = {
      ...item,
      savedAt: now,
      reviewCount: 0,
      correctCount: 0,
      wrongCount: 0,
    };
    items.push(savedItem);
  }

  writeStorage(items);
  return savedItem;
}

export function updateLexiconStatus(
  entryId: string,
  status: SavedLexiconStatus
): SavedLexiconItem {
  const items = readStorage();
  const index = items.findIndex((item) => item.entryId === entryId);

  if (index === -1) {
    throw new Error(`[savedLexicon.storage] Saved lexicon item with entryId "${entryId}" not found.`);
  }

  const updatedItem: SavedLexiconItem = {
    ...items[index],
    status,
  };

  items[index] = updatedItem;
  writeStorage(items);

  return updatedItem;
}

export function deleteSavedLexicon(entryId: string): void {
  const items = readStorage();
  const filtered = items.filter((item) => item.entryId !== entryId);
  writeStorage(filtered);
}

/*
 * ============================================================================
 * MANUAL BROWSER CONSOLE VERIFICATION EXAMPLE
 * ============================================================================
 * Run the following snippet in browser dev tools console to verify:
 *
 * import { getSavedLexicon, saveLexiconEntry, updateLexiconStatus, deleteSavedLexicon } from "./savedLexicon.storage";
 *
 * const saved = saveLexiconEntry({
 *   entryId: "lex-101",
 *   lessonId: "kakapo-demo",
 *   savedFromPackIds: ["pack-1"],
 *   status: "new",
 *   difficulty: 3,
 * });
 * console.log("Saved Item:", saved);
 *
 * const updatedStatus = updateLexiconStatus("lex-101", "learning");
 * console.log("Updated Status:", updatedStatus);
 *
 * console.log("All Saved for Lesson:", getSavedLexicon("kakapo-demo"));
 *
 * deleteSavedLexicon("lex-101");
 * console.log("After Delete:", getSavedLexicon("kakapo-demo"));
 */
