import type {
  LexiconEntry,
  LexiconStatFlags,
  UserVocabPack,
  UserVocabPackStats,
} from "../types/readingStudy.types";

const STORAGE_KEY = "ielts-water:vocab-packs";

function isClient(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function generateUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `pack-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

export function deriveLexiconStatFlags(entry: LexiconEntry): LexiconStatFlags {
  return {
    isAnswerCritical: Boolean(entry.isAnswerCritical || entry.source === "ANSWER_CRITICAL"),
    isTransfer: entry.transferValue === "high" || entry.transferValue === "medium",
    isMistakeLinked: Boolean(entry.relatedQuestionIds && entry.relatedQuestionIds.length > 0),
    isTechnicalOnly: Boolean(entry.isTechnicalOnly),
  };
}

function readStorage(): UserVocabPack[] {
  if (!isClient()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Normalize legacy records that might lack entryMeta
    return parsed.map((pack: Partial<UserVocabPack>) => ({
      ...pack,
      entryMeta: pack.entryMeta ?? {},
    })) as UserVocabPack[];
  } catch (err) {
    console.error("[vocabPack.storage] Error reading from localStorage:", err);
    return [];
  }
}

function writeStorage(packs: UserVocabPack[]): void {
  if (!isClient()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(packs));
  } catch (err) {
    console.error("[vocabPack.storage] Error writing to localStorage:", err);
  }
}

export function getAllVocabPacks(lessonId?: string): UserVocabPack[] {
  const packs = readStorage();
  if (!lessonId) return packs;
  return packs.filter((pack) => pack.lessonId === lessonId);
}

export function getVocabPackById(id: string): UserVocabPack | null {
  const packs = readStorage();
  return packs.find((pack) => pack.id === id) ?? null;
}

export function createVocabPack(
  input: Omit<UserVocabPack, "id" | "createdAt" | "updatedAt" | "stats" | "entryMeta">
): UserVocabPack {
  const now = new Date().toISOString();
  // Note: If created with existing entryIds, those entries will not be counted in
  // category stats until added/re-evaluated via addEntryToPack.
  const initialStats: UserVocabPackStats = {
    totalItems: input.entryIds.length,
    answerCriticalCount: 0,
    transferCount: 0,
    mistakeLinkedCount: 0,
    technicalOnlyCount: 0,
  };

  const newPack: UserVocabPack = {
    ...input,
    id: generateUUID(),
    entryMeta: {},
    createdAt: now,
    updatedAt: now,
    stats: initialStats,
  };

  const packs = readStorage();
  packs.push(newPack);
  writeStorage(packs);

  return newPack;
}

export function addEntryToPack(
  packId: string,
  entryId: string,
  entry: LexiconEntry
): UserVocabPack {
  const packs = readStorage();
  const index = packs.findIndex((pack) => pack.id === packId);

  if (index === -1) {
    throw new Error(`[vocabPack.storage] Pack with id "${packId}" not found.`);
  }

  const targetPack = packs[index];
  const newFlags = deriveLexiconStatFlags(entry);

  const existingFlags = targetPack.entryMeta[entryId];
  const isAlreadyInPack = targetPack.entryIds.includes(entryId);

  const updatedEntryIds = isAlreadyInPack
    ? targetPack.entryIds
    : [...targetPack.entryIds, entryId];

  const updatedEntryMeta: Record<string, LexiconStatFlags> = {
    ...targetPack.entryMeta,
    [entryId]: newFlags,
  };

  let newStats: UserVocabPackStats;

  if (existingFlags) {
    // Re-evaluating existing entry: subtract old flags then add new flags
    newStats = {
      totalItems: updatedEntryIds.length,
      answerCriticalCount: Math.max(
        0,
        targetPack.stats.answerCriticalCount -
          (existingFlags.isAnswerCritical ? 1 : 0) +
          (newFlags.isAnswerCritical ? 1 : 0)
      ),
      transferCount: Math.max(
        0,
        targetPack.stats.transferCount -
          (existingFlags.isTransfer ? 1 : 0) +
          (newFlags.isTransfer ? 1 : 0)
      ),
      mistakeLinkedCount: Math.max(
        0,
        targetPack.stats.mistakeLinkedCount -
          (existingFlags.isMistakeLinked ? 1 : 0) +
          (newFlags.isMistakeLinked ? 1 : 0)
      ),
      technicalOnlyCount: Math.max(
        0,
        targetPack.stats.technicalOnlyCount -
          (existingFlags.isTechnicalOnly ? 1 : 0) +
          (newFlags.isTechnicalOnly ? 1 : 0)
      ),
    };
  } else {
    // Adding new entry
    newStats = {
      totalItems: updatedEntryIds.length,
      answerCriticalCount:
        targetPack.stats.answerCriticalCount + (newFlags.isAnswerCritical ? 1 : 0),
      transferCount: targetPack.stats.transferCount + (newFlags.isTransfer ? 1 : 0),
      mistakeLinkedCount:
        targetPack.stats.mistakeLinkedCount + (newFlags.isMistakeLinked ? 1 : 0),
      technicalOnlyCount:
        targetPack.stats.technicalOnlyCount + (newFlags.isTechnicalOnly ? 1 : 0),
    };
  }

  const updatedPack: UserVocabPack = {
    ...targetPack,
    entryIds: updatedEntryIds,
    entryMeta: updatedEntryMeta,
    updatedAt: new Date().toISOString(),
    stats: newStats,
  };

  packs[index] = updatedPack;
  writeStorage(packs);

  return updatedPack;
}

export function removeEntryFromPack(packId: string, entryId: string): UserVocabPack {
  const packs = readStorage();
  const index = packs.findIndex((pack) => pack.id === packId);

  if (index === -1) {
    throw new Error(`[vocabPack.storage] Pack with id "${packId}" not found.`);
  }

  const targetPack = packs[index];
  const flags = targetPack.entryMeta[entryId];
  const updatedEntryIds = targetPack.entryIds.filter((id) => id !== entryId);

  const updatedEntryMeta = { ...targetPack.entryMeta };
  delete updatedEntryMeta[entryId];

  let updatedStats: UserVocabPackStats;

  if (flags) {
    updatedStats = {
      totalItems: updatedEntryIds.length,
      answerCriticalCount: Math.max(
        0,
        targetPack.stats.answerCriticalCount - (flags.isAnswerCritical ? 1 : 0)
      ),
      transferCount: Math.max(
        0,
        targetPack.stats.transferCount - (flags.isTransfer ? 1 : 0)
      ),
      mistakeLinkedCount: Math.max(
        0,
        targetPack.stats.mistakeLinkedCount - (flags.isMistakeLinked ? 1 : 0)
      ),
      technicalOnlyCount: Math.max(
        0,
        targetPack.stats.technicalOnlyCount - (flags.isTechnicalOnly ? 1 : 0)
      ),
    };
  } else {
    console.warn(
      `[vocabPack.storage] removeEntryFromPack: entryMeta flag missing for entryId "${entryId}" in pack "${packId}". Legacy data detected.`
    );
    updatedStats = {
      ...targetPack.stats,
      totalItems: updatedEntryIds.length,
    };
  }

  const updatedPack: UserVocabPack = {
    ...targetPack,
    entryIds: updatedEntryIds,
    entryMeta: updatedEntryMeta,
    updatedAt: new Date().toISOString(),
    stats: updatedStats,
  };

  packs[index] = updatedPack;
  writeStorage(packs);

  return updatedPack;
}

export function deleteVocabPack(id: string): void {
  const packs = readStorage();
  const filtered = packs.filter((pack) => pack.id !== id);
  writeStorage(filtered);
}

/*
 * ============================================================================
 * MANUAL BROWSER CONSOLE VERIFICATION EXAMPLE
 * ============================================================================
 * Run the following snippet in browser dev tools console to verify:
 *
 * import {
 *   getAllVocabPacks,
 *   createVocabPack,
 *   addEntryToPack,
 *   removeEntryFromPack,
 *   deleteVocabPack
 * } from "./vocabPack.storage";
 *
 * // 1. Create pack
 * const testPack = createVocabPack({
 *   lessonId: "kakapo-demo",
 *   title: "Test Pack",
 *   source: "study_mode",
 *   packLevel: "essential",
 *   entryIds: [],
 * });
 * console.log("Created Pack:", testPack);
 *
 * // 2. Add entry (increases stats)
 * const added = addEntryToPack(testPack.id, "word-101", {
 *   id: "word-101",
 *   text: "Conservation",
 *   normalizedText: "conservation",
 *   type: "noun",
 *   meaningVi: "Sự bảo tồn",
 *   simpleMeaningEn: "Protection of natural environment",
 *   collocations: [],
 *   synonyms: [],
 *   exampleBank: [],
 *   occurrences: [],
 *   source: "ANSWER_CRITICAL",
 *   learningPriority: "essential",
 *   transferValue: "high",
 *   spoilerLevel: "SAFE_BEFORE_ATTEMPT",
 *   isAnswerCritical: true,
 * });
 * console.log("Pack After Add (stats: answerCriticalCount=1, transferCount=1):", added);
 *
 * // 3. Remove entry (correctly decrements stats and entryMeta)
 * const removed = removeEntryFromPack(testPack.id, "word-101");
 * console.log("Pack After Remove (stats correctly reset to 0):", removed);
 *
 * // 4. Cleanup
 * deleteVocabPack(testPack.id);
 * console.log("Remaining Packs:", getAllVocabPacks("kakapo-demo"));
 */
