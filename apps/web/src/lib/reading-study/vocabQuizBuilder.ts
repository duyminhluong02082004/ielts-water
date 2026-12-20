import {
  isPassageManualLexiconSelection,
  type LexiconEntry,
  type ManualLexiconSelection,
} from "../../types/readingStudy.types";

// Deliberately lesson-agnostic: this pool item shape is the contract every
// quiz session/component is built against. A future pool factory (all
// lessons, weak words, due-for-review, etc.) only needs to produce
// VocabQuizPoolItem[] from wherever it reads storage — the session builder
// and modal below never assume a single-lesson pool.
export type VocabQuizSourceType = "teacher" | "looked_up" | "manual";

export type VocabQuizPoolItem = {
  // Composite and stable — entryId alone isn't safe once a pool can span
  // multiple lessons, since LexiconEntry ids aren't guaranteed globally
  // unique.
  itemKey: string;
  // The learner-owned id, when the pool's source knows it (the Vocabulary
  // page does). Required for words with no source reference to look up;
  // lesson pools leave it out and are resolved by (lessonId, entryId).
  savedVocabularyItemId?: string;
  entryId: string;
  lessonId: string;
  lessonTitle?: string;
  prompt: string;
  answerText: string;
  sourceType: VocabQuizSourceType;
  level?: string;
  paragraphId?: string;
  createdAt?: string;
};

export type VocabQuizQuestion = {
  // Usually one item. More than one only when buildVocabQuizSession
  // collapses pool items that share an identical (prompt, answerText) pair
  // — see groupPoolItemsIntoQuestionGroups. Every item in the group must be
  // credited when the question is answered, or a saved item's review stats
  // would silently never update.
  poolItems: VocabQuizPoolItem[];
  options: string[];
  correctOptionIndex: number;
};

export type VocabQuizSession = {
  questions: VocabQuizQuestion[];
};

// Codes, not copy — this builder has no opinion on what pool it was handed
// (one passage, a whole lesson, or eventually all saved words / weak words
// / due-for-review), so it can't write accurate UI text for "why not."
// Callers map these to their own scope-appropriate message.
export type VocabQuizGateReasonCode = "TOO_FEW_ITEMS" | "TOO_FEW_DISTINCT_ANSWERS";

export type VocabQuizGate = {
  canStart: boolean;
  reasonCode?: VocabQuizGateReasonCode;
};

export const MIN_QUIZ_POOL_ITEMS = 4;
const MIN_DISTINCT_ANSWERS = 4;
const OPTION_COUNT = 4;

function normalizeAnswerText(value: string) {
  return value.trim().toLowerCase();
}

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));

    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }

  return shuffled;
}

function buildAuthoredPoolItem({
  entry,
  lessonId,
  lessonTitle,
  sessionEntryIds,
}: {
  entry: LexiconEntry;
  lessonId: string;
  lessonTitle?: string;
  sessionEntryIds: Set<string>;
}): VocabQuizPoolItem {
  return {
    itemKey: `${lessonId}:${entry.id}`,
    entryId: entry.id,
    lessonId,
    lessonTitle,
    prompt: entry.text,
    answerText: entry.meaningVi,
    // Reuses the same "opened this session vs authored-only" heuristic
    // LexiconOverviewModal already applies for its My Lexicon source filter
    // — kept consistent rather than inventing a second classification.
    sourceType: sessionEntryIds.has(entry.id) ? "looked_up" : "teacher",
    level: entry.level,
    paragraphId: entry.occurrences[0]?.paragraphId,
  };
}

function buildManualPoolItem({
  selection,
  note,
  lessonId,
  lessonTitle,
}: {
  selection: ManualLexiconSelection;
  note: string;
  lessonId: string;
  lessonTitle?: string;
}): VocabQuizPoolItem {
  return {
    itemKey: `${lessonId}:${selection.id}`,
    entryId: selection.id,
    lessonId,
    lessonTitle,
    prompt: selection.selectedText,
    answerText: note,
    sourceType: "manual",
    // Batch 4: question-sourced selections have no paragraphId — the quiz
    // pool item field is already optional (authored entries with no
    // occurrence data leave it undefined too), so this degrades to "no
    // paragraph grouping" for those items rather than needing a new field.
    paragraphId: isPassageManualLexiconSelection(selection)
      ? selection.paragraphId
      : undefined,
    createdAt: selection.createdAt,
  };
}

/**
 * The only pool factory shipped today. Builds a lesson-scoped pool from the
 * two saved pools LexiconOverviewModal already has in memory (no extra
 * storage reads). A manual selection is only included when it has a
 * non-empty note — it has no meaning/IPA field of its own, so a note-less
 * selection has nothing to quiz on.
 */
export function buildLessonLexiconQuizPool({
  lessonId,
  lessonTitle,
  authoredEntries,
  manualSelections,
  sessionEntryIds,
}: {
  lessonId: string;
  lessonTitle?: string;
  authoredEntries: LexiconEntry[];
  manualSelections: ManualLexiconSelection[];
  sessionEntryIds: Set<string>;
}): VocabQuizPoolItem[] {
  const authoredItems = authoredEntries.map((entry) =>
    buildAuthoredPoolItem({ entry, lessonId, lessonTitle, sessionEntryIds }),
  );

  const manualItems = manualSelections
    .map((selection) => ({ selection, note: selection.note?.trim() }))
    .filter(
      (
        candidate,
      ): candidate is { selection: ManualLexiconSelection; note: string } =>
        Boolean(candidate.note),
    )
    .map(({ selection, note }) =>
      buildManualPoolItem({ selection, note, lessonId, lessonTitle }),
    );

  return [...authoredItems, ...manualItems];
}

/**
 * Requires both a minimum pool size and a minimum number of distinct
 * answers — a pool can be big enough by count but still unusable if most
 * saved meanings are near-duplicates, so the two conditions get distinct
 * reason codes instead of one generic "not enough words". Returns codes,
 * not messages: this function has no idea whether its pool is one
 * passage, a whole lesson, or (later) every saved word across lessons, so
 * it can't write accurate copy — that's the caller's job.
 */
export function canStartVocabQuiz(
  poolItems: VocabQuizPoolItem[],
): VocabQuizGate {
  if (poolItems.length < MIN_QUIZ_POOL_ITEMS) {
    return {
      canStart: false,
      reasonCode: "TOO_FEW_ITEMS",
    };
  }

  const distinctAnswerCount = new Set(
    poolItems.map((item) => normalizeAnswerText(item.answerText)),
  ).size;

  if (distinctAnswerCount < MIN_DISTINCT_ANSWERS) {
    return {
      canStart: false,
      reasonCode: "TOO_FEW_DISTINCT_ANSWERS",
    };
  }

  return { canStart: true };
}

// Groups pool items sharing an identical (prompt, answerText) pair into one
// question. This is a quiz-session-only dedupe — it never mutates saved
// storage — that matters once a future pool can span multiple lessons and
// the same word/meaning could be saved from more than one lesson.
function groupPoolItemsIntoQuestionGroups(poolItems: VocabQuizPoolItem[]) {
  const groups = new Map<string, VocabQuizPoolItem[]>();

  for (const item of poolItems) {
    const groupKey = `${item.prompt.trim().toLowerCase()}::${normalizeAnswerText(
      item.answerText,
    )}`;
    const existingGroup = groups.get(groupKey);

    if (existingGroup) {
      existingGroup.push(item);
    } else {
      groups.set(groupKey, [item]);
    }
  }

  return Array.from(groups.values());
}

export function buildVocabQuizSession(
  poolItems: VocabQuizPoolItem[],
): VocabQuizSession {
  const questionGroups = shuffle(groupPoolItemsIntoQuestionGroups(poolItems));

  // One representative answerText per distinct normalized value, used as
  // the shared distractor pool for every question.
  const distinctAnswers = Array.from(
    new Map(
      questionGroups.map((group) => [
        normalizeAnswerText(group[0].answerText),
        group[0].answerText,
      ]),
    ).values(),
  );

  const questions = questionGroups.map((group): VocabQuizQuestion => {
    const correctAnswer = group[0].answerText;
    const normalizedCorrectAnswer = normalizeAnswerText(correctAnswer);

    const distractors = shuffle(
      distinctAnswers.filter(
        (answer) => normalizeAnswerText(answer) !== normalizedCorrectAnswer,
      ),
    ).slice(0, OPTION_COUNT - 1);

    const options = shuffle([correctAnswer, ...distractors]);

    return {
      poolItems: group,
      options,
      correctOptionIndex: options.indexOf(correctAnswer),
    };
  });

  return { questions };
}
