import type { ReadingQuestion } from "../../types/reading.types";
import type { PracticeAssistUsage } from "../../types/learning.types";
import { areReadingAnswersEquivalent } from "../../lib/reading/answerScoring";
import type { ReadingHistoricalAnswerResult } from "../../lib/reading/answerHistoricalResolution";
import {
  isParagraphGistHintId,
  isQuickTranslateHintId,
  isSentenceHelpHintId,
  isTeacherLexiconHintId,
} from "../../lib/reading-exam/practiceAssistEconomy";
import type {
  LexiconEntry,
  ManualLexiconSelection,
  SavedLexiconItem,
} from "../../types/readingStudy.types";
import { isVocabularyItemDue } from "../../lib/vocabulary/reviewQueue";

export function isAnswerCorrect(userAnswer: string | undefined, correctAnswer: string) {
  return areReadingAnswersEquivalent(userAnswer, correctAnswer);
}

// Historical Attempt Review only — when a question has an entry in
// historicalResults, its stored result wins over a fresh live comparison
// (see lib/reading/answerHistoricalResolution.ts). Undefined/no-entry in
// every live context, where behavior is unchanged from Batch 2.
function resolveIsCorrect(
  question: ReadingQuestion,
  answer: string | undefined,
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>,
) {
  const historical = historicalResults?.[question.id];

  if (historical) return historical.isCorrect;

  return isAnswerCorrect(answer, question.correctAnswer);
}

export function getReviewSummary(
  questions: ReadingQuestion[],
  answers: Record<number, string>,
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>,
) {
  const total = questions.length;

  const correct = questions.filter((question) =>
    resolveIsCorrect(question, answers[question.id], historicalResults),
  ).length;

  const unanswered = questions.filter((question) => {
    const answer = answers[question.id];
    return !answer || !answer.trim();
  }).length;

  const wrong = total - correct - unanswered;

  const byType = questions.reduce<
    Record<
      string,
      {
        total: number;
        correct: number;
        wrong: number;
        unanswered: number;
      }
    >
  >((result, question) => {
    const key = question.questionType;

    if (!result[key]) {
      result[key] = {
        total: 0,
        correct: 0,
        wrong: 0,
        unanswered: 0,
      };
    }

    const answer = answers[question.id];
    const isUnanswered = !answer || !answer.trim();
    const isCorrect = resolveIsCorrect(question, answer, historicalResults);

    result[key].total += 1;

    if (isUnanswered) {
      result[key].unanswered += 1;
    } else if (isCorrect) {
      result[key].correct += 1;
    } else {
      result[key].wrong += 1;
    }

    return result;
  }, {});

  return {
    total,
    correct,
    wrong,
    unanswered,
    byType,
  };
}

export type StudyHelpUsageSummary = {
  creditsSpent: number;
  creditsBudget: number;
  totalUnlocked: number;
  gistCount: number;
  sentenceHelpCount: number;
  teacherLexiconCount: number;
  questionLanguageCount: number;
  quickTranslateCount: number;
};

// LI-01A: a pure, read-only restatement of a finalized attempt's
// assistUsage — proves unlock/reveal entitlement and credit spend only
// (see PracticeAssistUsage's own doc comment). Never claims a hint was
// read, understood, needed, or that it affected an answer.
const QUESTION_LANGUAGE_HINT_PREFIX = "question-language:";

export function getStudyHelpUsageSummary(
  assistUsage: PracticeAssistUsage,
): StudyHelpUsageSummary {
  // revealedHintIds is already write-idempotent (see spendPoints' doc
  // comment in practiceAssistEconomy.ts), but this summary treats it as a
  // Set defensively rather than depending on that guarantee — and array
  // order is never treated as chronological order.
  const uniqueHintIds = new Set(assistUsage.revealedHintIds);

  let gistCount = 0;
  let sentenceHelpCount = 0;
  let teacherLexiconCount = 0;
  let questionLanguageCount = 0;
  let quickTranslateCount = 0;

  for (const hintId of uniqueHintIds) {
    if (isParagraphGistHintId(hintId)) {
      gistCount += 1;
    } else if (isSentenceHelpHintId(hintId)) {
      sentenceHelpCount += 1;
    } else if (isTeacherLexiconHintId(hintId)) {
      teacherLexiconCount += 1;
    } else if (isQuickTranslateHintId(hintId)) {
      // RD-22B: a hint id only ever lands in revealedHintIds via
      // performQuickTranslateReveal's spendPoints call on a SUCCESSFUL
      // provider response — never on selection, on the action merely
      // appearing, or on a failed/loading attempt — so this count is
      // already exactly "successful contextual reveals". Reopening the
      // same reveal never adds a second entry (spendPoints/revealedHintIds
      // are id-deduped), so it can't inflate this count either.
      quickTranslateCount += 1;
    } else if (hintId.startsWith(QUESTION_LANGUAGE_HINT_PREFIX)) {
      questionLanguageCount += 1;
    }
  }

  return {
    creditsSpent: assistUsage.pointsSpent,
    creditsBudget: assistUsage.budget,
    totalUnlocked:
      gistCount +
      sentenceHelpCount +
      teacherLexiconCount +
      questionLanguageCount +
      quickTranslateCount,
    gistCount,
    sentenceHelpCount,
    teacherLexiconCount,
    questionLanguageCount,
    quickTranslateCount,
  };
}

// RD-21B: the canonical "which of this lesson's authored entries are
// currently saved" derivation — previously inline inside StudyAssistDrawer's
// myLexiconCount, extracted here so the Review → Vocabulary bridge in
// ReviewSummaryBar counts the exact same way, off the exact same inputs, and
// the two numbers can never drift apart.
export function getLessonSavedVocabularyEntries({
  allLexiconEntries,
  savedLexiconEntryIds,
}: {
  allLexiconEntries: LexiconEntry[];
  savedLexiconEntryIds: Set<string>;
}): LexiconEntry[] {
  return allLexiconEntries.filter((entry) =>
    savedLexiconEntryIds.has(entry.id),
  );
}

export type LessonVocabularyBridgeSummary = {
  totalCount: number;
  dueCount: number;
};

// RD-21B: total mirrors StudyAssistDrawer's existing "My Lexicon (N)" count
// exactly (authored entries actually saved, plus every manual selection —
// manual selections are already saved-on-creation, see RD-02/RD-06, so no
// separate saved-filter applies to them). Due-ness reuses
// isVocabularyItemDue — the same predicate /vocabulary's review queue uses —
// applied directly to each entry's own SavedLexiconItem (status/
// nextReviewAt), never a second, re-implemented scheduling check. A missing
// SavedLexiconItem for a counted entry should not happen (every counted
// entry/selection is, by construction, already saved) but is defensively
// treated as due, matching isVocabularyItemDue's own "never scheduled =>
// due" rule rather than silently under-counting.
/**
 * VOC-08 Foundation B2 — tightened per the identity/cutover audits, which
 * both flagged this file as the one place building its own entryId-keyed
 * index directly from a raw `SavedLexiconItem[]` array, bypassing the
 * storage abstraction. Named and documented explicitly rather than left
 * as an inline `new Map(...)`, because the reason it's actually safe is
 * no longer "entryId happens to be unique" as a property of the data
 * type — it's a property of WHO PRODUCED `savedLexiconItems`:
 * `vocabPackStorage.ts`'s repointed `listSavedLexiconItemsByLesson`
 * already scopes to one lesson AND projects from the learner-owned
 * identity resolver, which never lets two provenance records exist for
 * the same (lessonId, entryId) pair (it always searches before creating —
 * see `resolveOrCreateSavedVocabularyItemId`). If `savedLexiconItems` ever
 * comes from anywhere else, that guarantee stops holding and this index
 * would need re-deriving through the resolver directly instead.
 */
function indexSavedLexiconItemsByEntryId(
  savedLexiconItems: SavedLexiconItem[],
): Map<string, SavedLexiconItem> {
  return new Map(savedLexiconItems.map((item) => [item.entryId, item] as const));
}

export function getLessonVocabularyBridgeSummary({
  allLexiconEntries,
  savedLexiconEntryIds,
  savedLexiconItems,
  manualSelections,
  now = new Date(),
}: {
  allLexiconEntries: LexiconEntry[];
  savedLexiconEntryIds: Set<string>;
  savedLexiconItems: SavedLexiconItem[];
  manualSelections: ManualLexiconSelection[];
  now?: Date;
}): LessonVocabularyBridgeSummary {
  const savedItemByEntryId = indexSavedLexiconItemsByEntryId(savedLexiconItems);

  const authoredEntries = getLessonSavedVocabularyEntries({
    allLexiconEntries,
    savedLexiconEntryIds,
  });

  let dueCount = 0;

  for (const entry of authoredEntries) {
    const item = savedItemByEntryId.get(entry.id);
    if (!item || isVocabularyItemDue(item, now)) dueCount += 1;
  }

  for (const selection of manualSelections) {
    const item = savedItemByEntryId.get(selection.id);
    if (!item || isVocabularyItemDue(item, now)) dueCount += 1;
  }

  return {
    totalCount: authoredEntries.length + manualSelections.length,
    dueCount,
  };
}