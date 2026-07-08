import type {
  PassageMapItem as LegacyPassageMapItem,
  ReadingLesson,
  ReadingParagraph,
  ReadingQuestion,
  ReadingScopeConfig,
  SentenceBreakdown as LegacySentenceBreakdown,
  TeacherKeyword,
} from "../../types/reading.types";

import type {
  LexiconEntry,
  LexiconEntryType,
  LexiconSource,
  PassageMapItemV2,
  ReadingStudyData,
  ResolvedReadingStudyScope,
  SentenceBreakdownV2,
  SpoilerLevel,
  TransferValue,
  LearningPriority,
} from "../../types/readingStudy.types";

export type ReadingLessonWithStudyData = ReadingLesson & {
  study?: Partial<ReadingStudyData>;
};

export type ReadingStudyAttemptResponseLike = {
  questionId?: number;
  isCorrect?: boolean;
  correct?: boolean;
  status?: string;
};

export type ReadingStudyAttemptLike = {
  id?: string;
  responses?: ReadingStudyAttemptResponseLike[];
};

export type ResolveReadingStudyScopeParams = {
  lesson: ReadingLessonWithStudyData;
  scopeConfig: ReadingScopeConfig;
  attempt?: ReadingStudyAttemptLike | null;
};

function normalizeText(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function slugify(value: string) {
  return normalizeText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function uniqueById<T extends { id: string }>(items: T[]) {
  const seen = new Set<string>();
  const uniqueItems: T[] = [];

  for (const item of items) {
    if (seen.has(item.id)) continue;

    seen.add(item.id);
    uniqueItems.push(item);
  }

  return uniqueItems;
}

function getParagraphPassageNumber(
  paragraphs: ReadingParagraph[],
  paragraphId: string,
) {
  const paragraph = paragraphs.find((item) => item.id === paragraphId);

  return typeof paragraph?.passageNumber === "number"
    ? paragraph.passageNumber
    : 1;
}

function mapLegacyKeywordType(type?: TeacherKeyword["type"]): LexiconEntryType {
  if (type === "collocation") return "collocation";
  if (type === "paraphrase") return "paraphrase";
  if (type === "trap") return "trap language";
  if (type === "phrase") return "phrase";

  return "word";
}

function getLegacyKeywordSource(type?: TeacherKeyword["type"]): LexiconSource {
  if (type === "trap") return "QUESTION_LANGUAGE";
  if (type === "paraphrase") return "ACADEMIC_TRANSFER";
  if (type === "collocation") return "TEACHER_CURATED";
  if (type === "phrase") return "TEACHER_CURATED";

  return "PASSAGE_TEXT";
}

function getLegacyKeywordPriority(
  keyword: TeacherKeyword,
): LearningPriority {
  if (keyword.type === "trap" || keyword.type === "paraphrase") {
    return "essential";
  }

  if (keyword.level === "C1" || keyword.level === "C2") {
    return "core";
  }

  return "essential";
}

function getLegacyKeywordTransferValue(
  keyword: TeacherKeyword,
): TransferValue {
  if (
    keyword.type === "collocation" ||
    keyword.type === "phrase" ||
    keyword.type === "paraphrase"
  ) {
    return "high";
  }

  if (keyword.level === "C1" || keyword.level === "C2") {
    return "medium";
  }

  return "low";
}

function convertLegacyKeywordToLexiconEntry(
  keyword: TeacherKeyword,
  lesson: ReadingLesson,
): LexiconEntry {
  const passageNumber = getParagraphPassageNumber(
    lesson.paragraphs,
    keyword.paragraphId,
  );

  const type = mapLegacyKeywordType(keyword.type);
  const source = getLegacyKeywordSource(keyword.type);

  return {
    id: keyword.id || `legacy-keyword-${slugify(keyword.phrase)}`,
    text: keyword.phrase,
    normalizedText: normalizeText(keyword.phrase),

    level: keyword.level,
    type,

    ipaUK: keyword.ipaUk,
    ipaUS: keyword.ipaUs,

    meaningVi: keyword.meaningVi,
    simpleMeaningEn: keyword.simpleEnglish ?? keyword.meaningVi,

    contextMeaningVi: keyword.meaningVi,

    collocations: keyword.collocations ?? [],
    synonyms: keyword.synonyms ?? [],

    exampleBank: keyword.examples ?? [],

    occurrences: [
      {
        passageNumber,
        paragraphId: keyword.paragraphId,
        sentenceId: keyword.sentenceId,
      },
    ],

    source,
    learningPriority: getLegacyKeywordPriority(keyword),
    transferValue: getLegacyKeywordTransferValue(keyword),

    isAnswerCritical: keyword.type === "trap",
    isTechnicalOnly: false,

    topicTags: lesson.topic ? [lesson.topic] : [],
    skillTags: [],
    trapTags: keyword.type === "trap" ? ["trap-language"] : [],

    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  };
}

function convertLegacyPassageMapItem(
  item: LegacyPassageMapItem,
  lesson: ReadingLesson,
): PassageMapItemV2 {
  const passageNumber = getParagraphPassageNumber(
    lesson.paragraphs,
    item.paragraphId,
  );

  return {
    id: `legacy-map-${item.paragraphId}`,
    passageNumber,
    paragraphId: item.paragraphId,

    titleEn: item.title,
    titleVi: item.title,

    mainIdeaEn: item.summaryEn ?? item.summaryVi,
    mainIdeaVi: item.summaryVi,

    writerMove: item.readingFunction,
    writerMoveVi: item.readingFunction,

    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  };
}

function convertLegacySentenceBreakdown(
  item: LegacySentenceBreakdown,
  lesson: ReadingLesson,
): SentenceBreakdownV2 {
  const passageNumber = getParagraphPassageNumber(
    lesson.paragraphs,
    item.paragraphId,
  );

  return {
    id: item.id,
    passageNumber,
    paragraphId: item.paragraphId,

    original: item.original,
    simpleEnglish: item.simpleEnglish,
    vietnamese: item.vietnamese,

    chunks: item.chunks,

    grammarSkeleton: item.grammarSkeleton,
    readingFunction: item.readingFunction,
    readingFunctionVi: item.readingFunction,

    spoilerLevel: "SAFE_BEFORE_ATTEMPT",
  };
}

export function getReadingStudyData(
  lesson: ReadingLessonWithStudyData,
): ReadingStudyData {
  const study = lesson.study;

  const legacyLexicon =
    lesson.teacherKeywords?.map((keyword) =>
      convertLegacyKeywordToLexiconEntry(keyword, lesson),
    ) ?? [];

  const legacyPassageMaps =
    lesson.passageMap?.map((item) => convertLegacyPassageMapItem(item, lesson)) ??
    [];

  const legacySentenceBreakdowns =
    lesson.sentenceBreakdowns?.map((item) =>
      convertLegacySentenceBreakdown(item, lesson),
    ) ?? [];

  return {
    lexicon: uniqueById([...(study?.lexicon ?? []), ...legacyLexicon]),

    passageMaps: uniqueById([
      ...(study?.passageMaps ?? []),
      ...legacyPassageMaps,
    ]),

    sentenceBreakdowns: uniqueById([
      ...(study?.sentenceBreakdowns ?? []),
      ...legacySentenceBreakdowns,
    ]),
  };
}

function isFullStudyScope(scopeConfig: ReadingScopeConfig) {
  return scopeConfig.scopeKind === "full";
}

function createNumberSet(values: number[]) {
  return new Set(values.filter((value) => Number.isFinite(value)));
}

function hasQuestionIntersection(
  relatedQuestionIds: number[] | undefined,
  questionIdSet: Set<number>,
) {
  if (!relatedQuestionIds || relatedQuestionIds.length === 0) return false;

  return relatedQuestionIds.some((questionId) => questionIdSet.has(questionId));
}

function isLexiconEntryInScope(
  entry: LexiconEntry,
  scopeConfig: ReadingScopeConfig,
) {
  if (isFullStudyScope(scopeConfig)) return true;

  const passageNumberSet = createNumberSet(scopeConfig.passageNumbers);
  const questionIdSet = createNumberSet(scopeConfig.questionIds);

  const isInScopedPassage = entry.occurrences.some((occurrence) =>
    passageNumberSet.has(occurrence.passageNumber),
  );

  const isRelatedToScopedQuestion = hasQuestionIntersection(
    entry.relatedQuestionIds,
    questionIdSet,
  );

  return isInScopedPassage || isRelatedToScopedQuestion;
}

function isPassageMapItemInScope(
  item: PassageMapItemV2,
  scopeConfig: ReadingScopeConfig,
) {
  if (isFullStudyScope(scopeConfig)) return true;

  const passageNumberSet = createNumberSet(scopeConfig.passageNumbers);
  const questionIdSet = createNumberSet(scopeConfig.questionIds);

  return (
    passageNumberSet.has(item.passageNumber) ||
    hasQuestionIntersection(item.relatedQuestionIds, questionIdSet)
  );
}

function isSentenceBreakdownInScope(
  item: SentenceBreakdownV2,
  scopeConfig: ReadingScopeConfig,
) {
  if (isFullStudyScope(scopeConfig)) return true;

  const passageNumberSet = createNumberSet(scopeConfig.passageNumbers);
  const questionIdSet = createNumberSet(scopeConfig.questionIds);

  return (
    passageNumberSet.has(item.passageNumber) ||
    hasQuestionIntersection(item.relatedQuestionIds, questionIdSet)
  );
}

function isWrongAttemptResponse(response: ReadingStudyAttemptResponseLike) {
  if (typeof response.isCorrect === "boolean") {
    return !response.isCorrect;
  }

  if (typeof response.correct === "boolean") {
    return !response.correct;
  }

  const status = response.status?.trim().toUpperCase();

  return status === "WRONG" || status === "INCORRECT";
}

function getMistakeQuestionIds(attempt?: ReadingStudyAttemptLike | null) {
  if (!attempt?.responses) return [];

  return attempt.responses
    .filter(isWrongAttemptResponse)
    .map((response) => response.questionId)
    .filter((questionId): questionId is number => typeof questionId === "number");
}

function getQuestionEvidenceTextsById(questions: ReadingQuestion[]) {
  const evidenceByQuestionId = new Map<number, string>();

  for (const question of questions) {
    const evidenceText =
      question.evidenceText || question.displayEvidence || question.evidence;

    if (evidenceText) {
      evidenceByQuestionId.set(question.id, normalizeText(evidenceText));
    }
  }

  return evidenceByQuestionId;
}

function isEntryLinkedToMistake(
  entry: LexiconEntry,
  mistakeQuestionIdSet: Set<number>,
) {
  return hasQuestionIntersection(entry.relatedQuestionIds, mistakeQuestionIdSet);
}

function isAnswerCriticalEntry(entry: LexiconEntry, scopedQuestionIds: number[]) {
  if (entry.isAnswerCritical) return true;

  if (entry.source === "ANSWER_CRITICAL") return true;

  if (entry.source === "QUESTION_LANGUAGE") return true;

  if (scopedQuestionIds.length > 0) {
    return entry.relatedQuestionIds?.some((questionId) =>
      scopedQuestionIds.includes(questionId),
    );
  }

  return false;
}

function getLearningPriorityScore(priority: LexiconEntry["learningPriority"]) {
  if (priority === "essential") return 40;
  if (priority === "core") return 28;
  if (priority === "deep") return 16;

  return 4;
}

function getTransferValueScore(transferValue: LexiconEntry["transferValue"]) {
  if (transferValue === "high") return 26;
  if (transferValue === "medium") return 14;

  return 4;
}

export function getLexiconRecommendationScore({
  entry,
  scopedQuestionIds,
  mistakeQuestionIds,
}: {
  entry: LexiconEntry;
  scopedQuestionIds: number[];
  mistakeQuestionIds: number[];
}) {
  let score = 0;

  if (isEntryLinkedToMistake(entry, createNumberSet(mistakeQuestionIds))) {
    score += 100;
  }

  if (isAnswerCriticalEntry(entry, scopedQuestionIds)) {
    score += 70;
  }

  score += getLearningPriorityScore(entry.learningPriority);
  score += getTransferValueScore(entry.transferValue);

  if (
    entry.type === "collocation" ||
    entry.type === "phrasal verb" ||
    entry.type === "idiom" ||
    entry.type === "noun phrase" ||
    entry.type === "verb phrase" ||
    entry.type === "academic phrase"
  ) {
    score += 16;
  }

  if (entry.level === "C1" || entry.level === "C2" || entry.level === "C1-C2") {
    score += 12;
  }

  if (entry.source === "QUESTION_LANGUAGE") {
    score += 10;
  }

  if (entry.source === "ACADEMIC_TRANSFER") {
    score += 10;
  }

  if (entry.isTechnicalOnly) {
    score -= 40;
  }

  if (entry.learningPriority === "optional") {
    score -= 16;
  }

  return score;
}

function sortLexiconEntriesByRecommendation({
  entries,
  scopedQuestionIds,
  mistakeQuestionIds,
}: {
  entries: LexiconEntry[];
  scopedQuestionIds: number[];
  mistakeQuestionIds: number[];
}) {
  return [...entries].sort((firstEntry, secondEntry) => {
    const secondScore = getLexiconRecommendationScore({
      entry: secondEntry,
      scopedQuestionIds,
      mistakeQuestionIds,
    });

    const firstScore = getLexiconRecommendationScore({
      entry: firstEntry,
      scopedQuestionIds,
      mistakeQuestionIds,
    });

    return secondScore - firstScore;
  });
}

export function resolveReadingStudyScope({
  lesson,
  scopeConfig,
  attempt,
}: ResolveReadingStudyScopeParams): ResolvedReadingStudyScope {
  const studyData = getReadingStudyData(lesson);

  const visibleLexiconEntries = studyData.lexicon.filter((entry) =>
    isLexiconEntryInScope(entry, scopeConfig),
  );

  const visiblePassageMaps = studyData.passageMaps.filter((item) =>
    isPassageMapItemInScope(item, scopeConfig),
  );

  const visibleSentenceBreakdowns = studyData.sentenceBreakdowns.filter((item) =>
    isSentenceBreakdownInScope(item, scopeConfig),
  );

  const mistakeQuestionIds = getMistakeQuestionIds(attempt);
  const mistakeQuestionIdSet = createNumberSet(mistakeQuestionIds);

  const mistakeLinkedLexiconEntries = visibleLexiconEntries.filter((entry) =>
    isEntryLinkedToMistake(entry, mistakeQuestionIdSet),
  );

  const answerCriticalLexiconEntries = visibleLexiconEntries.filter((entry) =>
    isAnswerCriticalEntry(entry, scopeConfig.questionIds),
  );

  const recommendedLexiconEntries = sortLexiconEntriesByRecommendation({
    entries: visibleLexiconEntries,
    scopedQuestionIds: scopeConfig.questionIds,
    mistakeQuestionIds,
  });

  return {
    lessonId: lesson.testId,
    scopeId: scopeConfig.scopeId,
    scopeLabel: scopeConfig.scopeLabel,

    passageNumbers: scopeConfig.passageNumbers,
    questionIds: scopeConfig.questionIds,

    visibleLexiconEntries,
    visiblePassageMaps,
    visibleSentenceBreakdowns,

    mistakeLinkedLexiconEntries,
    answerCriticalLexiconEntries,
    recommendedLexiconEntries,
  };
}