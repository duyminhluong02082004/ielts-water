import type {
  LexiconEntry,
  LexiconStatFlags,
  ResolvedReadingStudyScope,
  StudyPackLevel,
  UserVocabPack,
  UserVocabPackSource,
  UserVocabPackStats,
} from "../../types/readingStudy.types";
import { deriveLexiconStatFlags } from "../../storage/vocabPack.storage";

export type VocabPackPreview = {
  packLevel: StudyPackLevel;
  entryIds: string[];
  entries: LexiconEntry[];
  stats: UserVocabPackStats;
  label: string;
  description: string;
};

type BuildVocabPackPreviewParams = {
  entries: LexiconEntry[];
  mistakeLinkedEntries?: LexiconEntry[];
  packLevel: StudyPackLevel;
  limit?: number;
  customEntryIds?: string[];
};

type BuildUserVocabPackParams = {
  lessonId: string;
  sourceAttemptId?: string;
  title: string;
  source: UserVocabPackSource;
  packLevel: StudyPackLevel;
  resolvedStudyScope: ResolvedReadingStudyScope;
  limit?: number;
  customEntryIds?: string[];
};

const DEFAULT_PACK_LIMITS: Record<StudyPackLevel, number | undefined> = {
  essential: 35,
  core: 60,
  deep: undefined,
  custom: undefined,
};

function normalizeForId(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function createVocabPackId({
  lessonId,
  packLevel,
}: {
  lessonId: string;
  packLevel: StudyPackLevel;
}) {
  const safeLessonId = normalizeForId(lessonId) || "lesson";
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).slice(2, 8);

  return `vocab-pack-${safeLessonId}-${packLevel}-${timestamp}-${randomPart}`;
}

function getPackLabel(packLevel: StudyPackLevel) {
  if (packLevel === "essential") return "Essential Pack";
  if (packLevel === "core") return "Core Pack";
  if (packLevel === "deep") return "Deep Pack";

  return "Custom Pack";
}

function getPackDescription(packLevel: StudyPackLevel) {
  if (packLevel === "essential") {
    return "A focused pack of high-priority words, phrases, answer-critical language, and mistake-linked items.";
  }

  if (packLevel === "core") {
    return "A broader pack for serious review, including essential items and useful transferable vocabulary.";
  }

  if (packLevel === "deep") {
    return "A full study pack for learners who want to mine the passage deeply.";
  }

  return "A learner-selected pack created from chosen vocabulary items.";
}

function getMistakeLinkedEntryIdSet(entries: LexiconEntry[]) {
  return new Set(entries.map((entry) => entry.id));
}

function isAnswerCriticalEntry(entry: LexiconEntry) {
  return entry.isAnswerCritical || entry.source === "ANSWER_CRITICAL";
}

function isTransferEntry(entry: LexiconEntry) {
  return entry.transferValue === "high" || entry.transferValue === "medium";
}

function isPhraseLike(entry: LexiconEntry) {
  return entry.type !== "word";
}

function getLearningPriorityScore(entry: LexiconEntry) {
  if (entry.learningPriority === "essential") return 40;
  if (entry.learningPriority === "core") return 28;
  if (entry.learningPriority === "deep") return 14;

  return 4;
}

function getTransferScore(entry: LexiconEntry) {
  if (entry.transferValue === "high") return 28;
  if (entry.transferValue === "medium") return 14;

  return 3;
}

function getEntryPackScore({
  entry,
  mistakeLinkedEntryIdSet,
}: {
  entry: LexiconEntry;
  mistakeLinkedEntryIdSet: Set<string>;
}) {
  let score = 0;

  if (mistakeLinkedEntryIdSet.has(entry.id)) score += 100;
  if (isAnswerCriticalEntry(entry)) score += 80;

  score += getLearningPriorityScore(entry);
  score += getTransferScore(entry);

  if (isPhraseLike(entry)) score += 14;

  if (entry.level === "C1" || entry.level === "C2" || entry.level === "C1-C2") {
    score += 10;
  }

  if (entry.source === "QUESTION_LANGUAGE") score += 12;
  if (entry.source === "ACADEMIC_TRANSFER") score += 12;

  if (entry.isTechnicalOnly) score -= 50;
  if (entry.learningPriority === "optional") score -= 20;

  return score;
}

function shouldIncludeInEssentialPack({
  entry,
  mistakeLinkedEntryIdSet,
}: {
  entry: LexiconEntry;
  mistakeLinkedEntryIdSet: Set<string>;
}) {
  if (entry.isTechnicalOnly) return false;

  if (mistakeLinkedEntryIdSet.has(entry.id)) return true;
  if (isAnswerCriticalEntry(entry)) return true;
  if (entry.learningPriority === "essential") return true;

  if (entry.transferValue === "high" && isPhraseLike(entry)) return true;

  return false;
}

function shouldIncludeInCorePack({
  entry,
  mistakeLinkedEntryIdSet,
}: {
  entry: LexiconEntry;
  mistakeLinkedEntryIdSet: Set<string>;
}) {
  if (entry.isTechnicalOnly) return false;

  if (
    shouldIncludeInEssentialPack({
      entry,
      mistakeLinkedEntryIdSet,
    })
  ) {
    return true;
  }

  if (entry.learningPriority === "core") return true;
  if (isTransferEntry(entry)) return true;
  if (isPhraseLike(entry) && entry.learningPriority !== "optional") return true;

  return false;
}

function shouldIncludeInDeepPack(entry: LexiconEntry) {
  if (entry.learningPriority === "optional") return true;

  return !entry.isTechnicalOnly || entry.transferValue !== "low";
}

function shouldIncludeEntry({
  entry,
  packLevel,
  mistakeLinkedEntryIdSet,
  customEntryIdSet,
}: {
  entry: LexiconEntry;
  packLevel: StudyPackLevel;
  mistakeLinkedEntryIdSet: Set<string>;
  customEntryIdSet: Set<string>;
}) {
  if (packLevel === "custom") {
    return customEntryIdSet.has(entry.id);
  }

  if (packLevel === "essential") {
    return shouldIncludeInEssentialPack({
      entry,
      mistakeLinkedEntryIdSet,
    });
  }

  if (packLevel === "core") {
    return shouldIncludeInCorePack({
      entry,
      mistakeLinkedEntryIdSet,
    });
  }

  return shouldIncludeInDeepPack(entry);
}

function getVocabPackStats({
  entries,
  mistakeLinkedEntryIdSet,
}: {
  entries: LexiconEntry[];
  mistakeLinkedEntryIdSet: Set<string>;
}): UserVocabPackStats {
  return {
    totalItems: entries.length,
    answerCriticalCount: entries.filter(isAnswerCriticalEntry).length,
    transferCount: entries.filter(isTransferEntry).length,
    mistakeLinkedCount: entries.filter((entry) =>
      mistakeLinkedEntryIdSet.has(entry.id),
    ).length,
    technicalOnlyCount: entries.filter((entry) => entry.isTechnicalOnly).length,
  };
}

function sortEntriesForPack({
  entries,
  mistakeLinkedEntryIdSet,
}: {
  entries: LexiconEntry[];
  mistakeLinkedEntryIdSet: Set<string>;
}) {
  return [...entries].sort((firstEntry, secondEntry) => {
    const secondScore = getEntryPackScore({
      entry: secondEntry,
      mistakeLinkedEntryIdSet,
    });

    const firstScore = getEntryPackScore({
      entry: firstEntry,
      mistakeLinkedEntryIdSet,
    });

    if (secondScore !== firstScore) {
      return secondScore - firstScore;
    }

    return firstEntry.text.localeCompare(secondEntry.text);
  });
}

export function buildVocabPackPreview({
  entries,
  mistakeLinkedEntries = [],
  packLevel,
  limit,
  customEntryIds = [],
}: BuildVocabPackPreviewParams): VocabPackPreview {
  const mistakeLinkedEntryIdSet =
    getMistakeLinkedEntryIdSet(mistakeLinkedEntries);
  const customEntryIdSet = new Set(customEntryIds);

  const resolvedLimit = limit ?? DEFAULT_PACK_LIMITS[packLevel];

  const selectedEntries = sortEntriesForPack({
    entries: entries.filter((entry) =>
      shouldIncludeEntry({
        entry,
        packLevel,
        mistakeLinkedEntryIdSet,
        customEntryIdSet,
      }),
    ),
    mistakeLinkedEntryIdSet,
  });

  const limitedEntries =
    typeof resolvedLimit === "number"
      ? selectedEntries.slice(0, resolvedLimit)
      : selectedEntries;

  return {
    packLevel,
    entryIds: limitedEntries.map((entry) => entry.id),
    entries: limitedEntries,
    stats: getVocabPackStats({
      entries: limitedEntries,
      mistakeLinkedEntryIdSet,
    }),
    label: getPackLabel(packLevel),
    description: getPackDescription(packLevel),
  };
}

export function buildVocabPackPreviewFromStudyScope({
  resolvedStudyScope,
  packLevel,
  limit,
  customEntryIds,
}: {
  resolvedStudyScope: ResolvedReadingStudyScope;
  packLevel: StudyPackLevel;
  limit?: number;
  customEntryIds?: string[];
}) {
  return buildVocabPackPreview({
    entries: resolvedStudyScope.recommendedLexiconEntries,
    mistakeLinkedEntries: resolvedStudyScope.mistakeLinkedLexiconEntries,
    packLevel,
    limit,
    customEntryIds,
  });
}

function deriveEntryMeta(entries: LexiconEntry[]): Record<string, LexiconStatFlags> {
  const meta: Record<string, LexiconStatFlags> = {};
  for (const entry of entries) {
    meta[entry.id] = deriveLexiconStatFlags(entry);
  }
  return meta;
}

export function createUserVocabPackFromPreview({
  lessonId,
  sourceAttemptId,
  title,
  source,
  preview,
}: {
  lessonId: string;
  sourceAttemptId?: string;
  title: string;
  source: UserVocabPackSource;
  preview: VocabPackPreview;
}): UserVocabPack {
  const now = new Date().toISOString();

  return {
    id: createVocabPackId({
      lessonId,
      packLevel: preview.packLevel,
    }),

    lessonId,
    sourceAttemptId,

    title,
    source,
    packLevel: preview.packLevel,

    entryIds: preview.entryIds,
    entryMeta: deriveEntryMeta(preview.entries),

    createdAt: now,
    updatedAt: now,

    stats: preview.stats,
  };
}

export function buildUserVocabPack({
  lessonId,
  sourceAttemptId,
  title,
  source,
  packLevel,
  resolvedStudyScope,
  limit,
  customEntryIds,
}: BuildUserVocabPackParams): UserVocabPack {
  const preview = buildVocabPackPreviewFromStudyScope({
    resolvedStudyScope,
    packLevel,
    limit,
    customEntryIds,
  });

  const now = new Date().toISOString();

  return {
    id: createVocabPackId({
      lessonId,
      packLevel,
    }),

    lessonId,
    sourceAttemptId,

    title,
    source,
    packLevel,

    entryIds: preview.entryIds,
    entryMeta: deriveEntryMeta(preview.entries),

    createdAt: now,
    updatedAt: now,

    stats: preview.stats,
  };
}