import { readingLessonBundles } from "../../data/reading/reading-lessons";
import { listSavedLexiconItems } from "../../storage/reading-study/vocabPackStorage";
import { listAllManualLexiconSelections } from "../../storage/reading-study/manualLexiconStorage";
import type {
  LexiconEntry,
  ManualLexiconSelection,
  SavedLexiconStatus,
} from "../../types/readingStudy.types";
import type { VocabQuizPoolItem } from "../reading-study/vocabQuizBuilder";
import { isVocabularyItemDue } from "./reviewQueue";

export type UnifiedVocabularyItem = {
  id: string; // entryId or manual selection id
  term: string;
  normalizedTerm: string;
  type?: string;
  level?: string;
  ipaUK?: string;
  ipaUS?: string;
  audioUK?: string;
  audioUS?: string;
  meaningVi: string;
  simpleMeaningEn?: string;
  academicMeaningEn?: string;
  contextSentence?: string;
  contextMeaningVi?: string;
  collocations: string[];
  synonyms: string[];
  antonyms: string[];
  wordFamily?: {
    noun?: string[];
    verb?: string[];
    adjective?: string[];
    adverb?: string[];
  };
  sourceKind: "teacher" | "manual" | "quick_translate";
  lessonId: string;
  lessonTitle: string;
  savedAt: string;
  status: SavedLexiconStatus;
  difficulty: number;
  reviewCount: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  reviewIntervalDays?: number;
  userNote?: string;
  rawEntry?: LexiconEntry;
  rawManualSelection?: ManualLexiconSelection;
};

export type VocabularyFilterQuery = {
  searchQuery?: string;
  status?: "all" | SavedLexiconStatus;
  lessonId?: "all" | string;
  level?: "all" | string;
  sourceKind?: "all" | "teacher" | "manual" | "quick_translate";
  /** Keeps only words the review scheduler considers due right now. */
  dueOnly?: boolean;
  sort?: "newest" | "oldest" | "az" | "za" | "review_needed" | "due_soonest";
};

export type VocabularyOverviewStats = {
  total: number;
  learning: number;
  known: number;
  newItems: number;
  lessonsCoveredCount: number;
};

function normalizeString(str: string): string {
  return str.trim().toLowerCase();
}

/**
 * Builds a fast lookup map of all teacher lexicon entries across all lessons.
 */
function buildTeacherLexiconMap(): Map<string, { entry: LexiconEntry; lessonId: string; lessonTitle: string }> {
  const map = new Map<string, { entry: LexiconEntry; lessonId: string; lessonTitle: string }>();

  for (const bundle of readingLessonBundles) {
    const lesson = bundle.lesson;
    const lexiconEntries = lesson.study?.lexicon || [];
    for (const entry of lexiconEntries) {
      if (!map.has(entry.id)) {
        map.set(entry.id, {
          entry,
          lessonId: lesson.testId,
          lessonTitle: lesson.title,
        });
      }
    }
  }

  return map;
}

/**
 * Builds a fast lookup map of lesson titles by testId.
 */
export function getLessonTitleMap(): Map<string, string> {
  const map = new Map<string, string>();
  for (const bundle of readingLessonBundles) {
    map.set(bundle.lesson.testId, bundle.lesson.title);
  }
  return map;
}

/**
 * Reads all saved vocabulary items and transforms them into a unified list
 * with full lexical and lesson metadata.
 */
export function loadAllSavedVocabularyItems(): UnifiedVocabularyItem[] {
  const savedItems = listSavedLexiconItems();
  const manualSelections = listAllManualLexiconSelections();
  const teacherMap = buildTeacherLexiconMap();
  const lessonTitleMap = getLessonTitleMap();

  const manualMap = new Map<string, ManualLexiconSelection>();
  for (const manual of manualSelections) {
    manualMap.set(manual.id, manual);
  }

  const results: UnifiedVocabularyItem[] = [];

  for (const saved of savedItems) {
    // 1. Check if it's a teacher lexicon entry
    const teacherData = teacherMap.get(saved.entryId);
    if (teacherData) {
      const entry = teacherData.entry;
      const lessonTitle = lessonTitleMap.get(saved.lessonId) || teacherData.lessonTitle;

      results.push({
        id: saved.entryId,
        term: entry.text,
        normalizedTerm: entry.normalizedText || normalizeString(entry.text),
        type: entry.type,
        level: entry.level,
        ipaUK: entry.ipaUK,
        ipaUS: entry.ipaUS,
        audioUK: entry.audioUK,
        audioUS: entry.audioUS,
        meaningVi: entry.meaningVi,
        simpleMeaningEn: entry.simpleMeaningEn,
        academicMeaningEn: entry.academicMeaningEn,
        contextSentence: entry.originalSentence || entry.exampleBank?.[0]?.en,
        contextMeaningVi: entry.contextMeaningVi || entry.exampleBank?.[0]?.vi,
        collocations: entry.collocations || [],
        synonyms: entry.synonyms || [],
        antonyms: entry.antonyms || [],
        wordFamily: entry.wordFamily,
        sourceKind: "teacher",
        lessonId: saved.lessonId || teacherData.lessonId,
        lessonTitle,
        savedAt: saved.savedAt,
        status: saved.status || "new",
        difficulty: saved.difficulty || 3,
        reviewCount: saved.reviewCount || 0,
        correctCount: saved.correctCount || 0,
        wrongCount: saved.wrongCount || 0,
        lastReviewedAt: saved.lastReviewedAt,
        nextReviewAt: saved.nextReviewAt,
        reviewIntervalDays: saved.reviewIntervalDays,
        userNote: saved.userNote,
        rawEntry: entry,
      });
      continue;
    }

    // 2. Check if it's a manual selection entry
    const manual = manualMap.get(saved.entryId);
    if (manual) {
      const lessonTitle = lessonTitleMap.get(saved.lessonId) || manual.lessonId;
      // RD-22B: a Quick Translate save is a PassageManualLexiconSelection
      // with source "QUICK_TRANSLATE" — same storage/shape as a Manual
      // Selection, distinguished only by this field. `isQuickTranslate`
      // narrows the union at the type level first (only
      // PassageManualLexiconSelection ever carries this source/
      // translatedText), then the value check confirms provenance.
      const isQuickTranslate =
        "source" in manual && manual.source === "QUICK_TRANSLATE";
      const quickTranslateText =
        "translatedText" in manual ? manual.translatedText : undefined;

      results.push({
        id: manual.id,
        term: manual.selectedText,
        normalizedTerm: normalizeString(manual.selectedText),
        type: "từ chọn",
        meaningVi:
          (isQuickTranslate ? quickTranslateText : undefined) ||
          manual.note ||
          "Đoạn văn lưu từ bài đọc",
        contextSentence: manual.contextSentence,
        collocations: [],
        synonyms: [],
        antonyms: [],
        sourceKind: isQuickTranslate ? "quick_translate" : "manual",
        lessonId: manual.lessonId,
        lessonTitle,
        savedAt: saved.savedAt || manual.createdAt,
        status: saved.status || "new",
        difficulty: saved.difficulty || 3,
        reviewCount: saved.reviewCount || 0,
        correctCount: saved.correctCount || 0,
        wrongCount: saved.wrongCount || 0,
        lastReviewedAt: saved.lastReviewedAt,
        nextReviewAt: saved.nextReviewAt,
        reviewIntervalDays: saved.reviewIntervalDays,
        userNote: manual.note,
        rawManualSelection: manual,
      });
      continue;
    }

    // 3. Fallback for unlinked saved items
    results.push({
      id: saved.entryId,
      term: saved.entryId,
      normalizedTerm: normalizeString(saved.entryId),
      meaningVi: "Từ đã lưu",
      collocations: [],
      synonyms: [],
      antonyms: [],
      sourceKind: "teacher",
      lessonId: saved.lessonId,
      lessonTitle: lessonTitleMap.get(saved.lessonId) || saved.lessonId,
      savedAt: saved.savedAt,
      status: saved.status || "new",
      difficulty: saved.difficulty || 3,
      reviewCount: saved.reviewCount || 0,
      correctCount: saved.correctCount || 0,
      wrongCount: saved.wrongCount || 0,
      lastReviewedAt: saved.lastReviewedAt,
      nextReviewAt: saved.nextReviewAt,
      reviewIntervalDays: saved.reviewIntervalDays,
      userNote: saved.userNote,
    });
  }

  return results;
}

/**
 * Filters and sorts unified vocabulary items.
 */
export function filterAndSortVocabularyItems(
  items: UnifiedVocabularyItem[],
  query: VocabularyFilterQuery,
): UnifiedVocabularyItem[] {
  let filtered = [...items];

  // 1. Text search
  if (query.searchQuery && query.searchQuery.trim()) {
    const q = normalizeString(query.searchQuery);
    filtered = filtered.filter(
      (item) =>
        item.normalizedTerm.includes(q) ||
        normalizeString(item.meaningVi).includes(q) ||
        (item.simpleMeaningEn && normalizeString(item.simpleMeaningEn).includes(q)) ||
        (item.userNote && normalizeString(item.userNote).includes(q)),
    );
  }

  // 2. Status filter
  if (query.status && query.status !== "all") {
    filtered = filtered.filter((item) => item.status === query.status);
  }

  // 3. Lesson filter
  if (query.lessonId && query.lessonId !== "all") {
    filtered = filtered.filter((item) => item.lessonId === query.lessonId);
  }

  // 4. Level filter
  if (query.level && query.level !== "all") {
    filtered = filtered.filter((item) => item.level === query.level);
  }

  // 5. Source kind filter
  if (query.sourceKind && query.sourceKind !== "all") {
    filtered = filtered.filter((item) => item.sourceKind === query.sourceKind);
  }

  // 6. Due-for-review filter
  if (query.dueOnly) {
    const now = new Date();
    filtered = filtered.filter((item) => isVocabularyItemDue(item, now));
  }

  // 7. Sort
  const sort = query.sort || "newest";
  filtered.sort((a, b) => {
    switch (sort) {
      case "newest":
        return new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime();
      case "oldest":
        return new Date(a.savedAt).getTime() - new Date(b.savedAt).getTime();
      case "az":
        return a.term.localeCompare(b.term);
      case "za":
        return b.term.localeCompare(a.term);
      case "due_soonest": {
        // Never-reviewed words are due now, so they lead; the rest follow by
        // how overdue they are.
        const aDue = a.nextReviewAt ? Date.parse(a.nextReviewAt) : 0;
        const bDue = b.nextReviewAt ? Date.parse(b.nextReviewAt) : 0;
        return aDue - bDue;
      }
      case "review_needed":
        // Prioritize items with more wrong answers or never reviewed
        if (a.wrongCount !== b.wrongCount) {
          return b.wrongCount - a.wrongCount;
        }
        return a.reviewCount - b.reviewCount;
      default:
        return 0;
    }
  });

  return filtered;
}

/**
 * Calculates statistics for all saved vocabulary items.
 */
export function calculateVocabularyStats(items: UnifiedVocabularyItem[]): VocabularyOverviewStats {
  const lessonsSet = new Set<string>();
  let learning = 0;
  let known = 0;
  let newItems = 0;

  for (const item of items) {
    if (item.lessonId) lessonsSet.add(item.lessonId);
    if (item.status === "learning") learning++;
    else if (item.status === "known") known++;
    else newItems++;
  }

  return {
    total: items.length,
    learning,
    known,
    newItems,
    lessonsCoveredCount: lessonsSet.size,
  };
}

/**
 * Converts unified vocabulary items into pool items for the quiz engine.
 */
export function buildGlobalVocabQuizPool(items: UnifiedVocabularyItem[]): VocabQuizPoolItem[] {
  return items.map((item) => ({
    itemKey: `${item.lessonId}:${item.id}`,
    entryId: item.id,
    lessonId: item.lessonId,
    lessonTitle: item.lessonTitle,
    prompt: item.term,
    answerText: item.meaningVi,
    // RD-22B: the quiz engine's VocabQuizSourceType union ("teacher" |
    // "looked_up" | "manual") predates "quick_translate" and is out of
    // this task's scope to extend — a Quick Translate save is a learner-
    // captured item with no authored entry behind it, same as a Manual
    // Selection, so it maps there explicitly rather than falling through
    // to "teacher" by default.
    sourceType:
      item.sourceKind === "manual" || item.sourceKind === "quick_translate"
        ? "manual"
        : "teacher",
    level: item.level,
    createdAt: item.savedAt,
  }));
}
