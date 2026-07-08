import type {
  QuestionNavigatorItem,
  ReadingLesson,
  ReadingParagraph,
  ReadingQuestion,
  ReadingQuestionGroup,
  ReadingQuestionType,
  ReadingScopeConfig,
  ReadingScopeKind,
} from "../../types/reading.types";

export type { ReadingScopeConfig, ReadingScopeKind };

// export type ReadingScopeKind =
//   | "full"
//   | "passage"
//   | "group"
//   | "type"
//   | "mixed"
//   | "range";

// export type ReadingScopeConfig = {
//   scopeId: string;
//   scopeKind: ReadingScopeKind;
//   scopeLabel: string;
//   questionIds: number[];
//   passageNumbers: number[];
//   groupIds: string[];
// };

export type ResolvedReadingScope = {
  scopeConfig: ReadingScopeConfig;
  visibleQuestions: ReadingQuestion[];
  visibleQuestionGroups: ReadingQuestionGroup[];
  visibleParagraphs: ReadingParagraph[];
  visibleNavigatorItems: QuestionNavigatorItem[];
};

type SearchParamsLike = {
  get(name: string): string | null;
};

const FULL_SCOPE_ID = "full";

const QUESTION_TYPE_LABELS: Record<ReadingQuestionType, string> = {
  TRUE_FALSE_NOT_GIVEN: "True / False / Not Given",
  YES_NO_NOT_GIVEN: "Yes / No / Not Given",
  SENTENCE_COMPLETION: "Sentence Completion",
  NOTE_COMPLETION: "Note Completion",
  SUMMARY_COMPLETION: "Summary Completion",
  TABLE_COMPLETION: "Table Completion",
  FLOW_CHART_COMPLETION: "Flow-chart Completion",
  DIAGRAM_LABELING: "Diagram Labeling",
  MATCHING_HEADINGS: "Matching Headings",
  MATCHING_INFORMATION: "Matching Information",
  MATCHING_FEATURES: "Matching Features",
  MATCHING_SENTENCE_ENDINGS: "Matching Sentence Endings",
  MULTIPLE_CHOICE: "Multiple Choice",
  MULTIPLE_SELECTION: "Multiple Selection",
  SHORT_ANSWER: "Short Answer",
};

const VALID_QUESTION_TYPES = new Set<ReadingQuestionType>(
  Object.keys(QUESTION_TYPE_LABELS) as ReadingQuestionType[],
);

function isReadingQuestionType(value: string): value is ReadingQuestionType {
  return VALID_QUESTION_TYPES.has(value as ReadingQuestionType);
}

function normalizeScopeValue(value: string | null) {
  if (!value) return "";
  return value.trim();
}

function splitScopeValue(rawScope: string) {
  const separatorIndex = rawScope.indexOf(":");

  if (separatorIndex === -1) {
    return {
      kind: rawScope,
      payload: "",
    };
  }

  return {
    kind: rawScope.slice(0, separatorIndex).trim(),
    payload: rawScope.slice(separatorIndex + 1).trim(),
  };
}

function getLessonQuestionIds(lesson: ReadingLesson) {
  return lesson.questions.map((question) => question.id);
}

function getQuestionsByIds(lesson: ReadingLesson, questionIds: number[]) {
  const questionIdSet = new Set(questionIds);

  return lesson.questions.filter((question) => questionIdSet.has(question.id));
}

function getOrderedUniqueQuestionIds(
  lesson: ReadingLesson,
  rawQuestionIds: number[],
) {
  const rawQuestionIdSet = new Set(rawQuestionIds);

  return lesson.questions
    .filter((question) => rawQuestionIdSet.has(question.id))
    .map((question) => question.id);
}

function getOrderedUniqueGroupIds(
  lesson: ReadingLesson,
  rawGroupIds: string[],
) {
  const rawGroupIdSet = new Set(rawGroupIds);

  return lesson.questionGroups
    .filter((group) => rawGroupIdSet.has(group.id))
    .map((group) => group.id);
}

function getQuestionIdsForGroups(
  lesson: ReadingLesson,
  groupIds: string[],
) {
  const groupIdSet = new Set(groupIds);

  const questionIds = lesson.questionGroups
    .filter((group) => groupIdSet.has(group.id))
    .flatMap((group) => group.questionIds);

  return getOrderedUniqueQuestionIds(lesson, questionIds);
}

function getGroupIdsForQuestions(
  lesson: ReadingLesson,
  questionIds: number[],
) {
  const questionIdSet = new Set(questionIds);

  return lesson.questionGroups
    .filter((group) =>
      group.questionIds.some((questionId) => questionIdSet.has(questionId)),
    )
    .map((group) => group.id);
}

function getLessonPassageNumbers(lesson: ReadingLesson) {
  const passageNumbers = new Set<number>();

  lesson.questions.forEach((question) => {
    if (typeof question.passageNumber === "number") {
      passageNumbers.add(question.passageNumber);
    }
  });

  if (passageNumbers.size > 0) {
    return Array.from(passageNumbers).sort((a, b) => a - b);
  }

  if (typeof lesson.passageNumber === "number") {
    return [lesson.passageNumber];
  }

  return [1];
}

function getPassageNumbersForQuestions(
  lesson: ReadingLesson,
  questionIds: number[],
) {
  const questions = getQuestionsByIds(lesson, questionIds);
  const passageNumbers = new Set<number>();

  questions.forEach((question) => {
    if (typeof question.passageNumber === "number") {
      passageNumbers.add(question.passageNumber);
    }
  });

  if (passageNumbers.size > 0) {
    return Array.from(passageNumbers).sort((a, b) => a - b);
  }

  if (typeof lesson.passageNumber === "number") {
    return [lesson.passageNumber];
  }

  return [1];
}

function getQuestionsForPassage(
  lesson: ReadingLesson,
  passageNumber: number,
) {
  const questionsWithPassageNumber = lesson.questions.filter(
    (question) => typeof question.passageNumber === "number",
  );

  if (questionsWithPassageNumber.length === 0) {
    return passageNumber === 1 ? lesson.questions : [];
  }

  return lesson.questions.filter(
    (question) => question.passageNumber === passageNumber,
  );
}

function getQuestionNumberRuns(questionNumbers: number[]) {
  const sortedNumbers = Array.from(new Set(questionNumbers)).sort(
    (a, b) => a - b,
  );

  const runs: Array<{ start: number; end: number }> = [];

  sortedNumbers.forEach((questionNumber) => {
    const lastRun = runs[runs.length - 1];

    if (!lastRun || questionNumber !== lastRun.end + 1) {
      runs.push({
        start: questionNumber,
        end: questionNumber,
      });
      return;
    }

    lastRun.end = questionNumber;
  });

  return runs;
}

function formatQuestionRun(
  run: { start: number; end: number },
  compact: boolean,
) {
  if (run.start === run.end) {
    return compact ? `Q${run.start}` : `Question ${run.start}`;
  }

  return compact ? `Q${run.start}–${run.end}` : `Questions ${run.start}–${run.end}`;
}

function formatQuestionRangeFromQuestions(
  questions: ReadingQuestion[],
  options?: {
    compact?: boolean;
  },
) {
  const compact = options?.compact ?? false;
  const questionNumbers = questions.map((question) => question.questionNumber);
  const runs = getQuestionNumberRuns(questionNumbers);

  if (runs.length === 0) {
    return compact ? "0 questions" : "No questions";
  }

  return runs.map((run) => formatQuestionRun(run, compact)).join(" + ");
}

function formatQuestionRangeFromIds(
  lesson: ReadingLesson,
  questionIds: number[],
  options?: {
    compact?: boolean;
  },
) {
  return formatQuestionRangeFromQuestions(
    getQuestionsByIds(lesson, questionIds),
    options,
  );
}

function getQuestionTypeLabel(questionType: ReadingQuestionType) {
  return QUESTION_TYPE_LABELS[questionType] ?? questionType;
}

function getFullScopeLabel(lesson: ReadingLesson) {
  const passageCount = getLessonPassageNumbers(lesson).length;
  const questionCount = lesson.questions.length;

  if (passageCount === 3 && questionCount >= 36 && questionCount <= 42) {
    return `Full IELTS Reading Test · ${questionCount} questions`;
  }

  if (passageCount > 1) {
    return `Full Lesson · ${passageCount} passages · ${questionCount} questions`;
  }

  return `Full Lesson · ${questionCount} questions`;
}

function createFullScopeConfig(lesson: ReadingLesson): ReadingScopeConfig {
  const questionIds = getLessonQuestionIds(lesson);

  return {
    scopeId: FULL_SCOPE_ID,
    scopeKind: "full",
    scopeLabel: getFullScopeLabel(lesson),
    questionIds,
    passageNumbers: getLessonPassageNumbers(lesson),
    groupIds: lesson.questionGroups.map((group) => group.id),
  };
}

function createPassageScopeConfig(
  lesson: ReadingLesson,
  passageNumber: number,
): ReadingScopeConfig | null {
  const lessonPassageNumbers = getLessonPassageNumbers(lesson);

  if (!lessonPassageNumbers.includes(passageNumber)) {
    return null;
  }

  const visibleQuestions = getQuestionsForPassage(lesson, passageNumber);

  if (visibleQuestions.length === 0) {
    return null;
  }

  const questionIds = visibleQuestions.map((question) => question.id);
  const groupIds = getGroupIdsForQuestions(lesson, questionIds);

  return {
    scopeId: `passage-${passageNumber}`,
    scopeKind: "passage",
    scopeLabel: `Passage ${passageNumber} · ${formatQuestionRangeFromQuestions(
      visibleQuestions,
    )}`,
    questionIds,
    passageNumbers: [passageNumber],
    groupIds,
  };
}

function createGroupScopeConfig(
  lesson: ReadingLesson,
  groupId: string,
): ReadingScopeConfig | null {
  const group = lesson.questionGroups.find(
    (candidateGroup) => candidateGroup.id === groupId,
  );

  if (!group) {
    return null;
  }

  const questionIds = getOrderedUniqueQuestionIds(lesson, group.questionIds);

  if (questionIds.length === 0) {
    return null;
  }

  const visibleQuestions = getQuestionsByIds(lesson, questionIds);
  const passageNumbers = getPassageNumbersForQuestions(lesson, questionIds);

  return {
    scopeId: `group-${group.id}`,
    scopeKind: "group",
    scopeLabel: `${getQuestionTypeLabel(group.questionType)} · ${formatQuestionRangeFromQuestions(
      visibleQuestions,
      { compact: true },
    )}`,
    questionIds,
    passageNumbers,
    groupIds: [group.id],
  };
}


function normalizeMixedGroupId(rawGroupId: string) {
  const trimmedGroupId = rawGroupId.trim();

  if (!trimmedGroupId) return "";

  const { kind, payload } = splitScopeValue(trimmedGroupId);

  if (kind === "group" && payload) {
    return payload;
  }

  return trimmedGroupId;
}

function createMixedScopeConfig(
  lesson: ReadingLesson,
  rawGroupIds: string[],
): ReadingScopeConfig | null {
  const cleanedGroupIds = rawGroupIds
    .map(normalizeMixedGroupId)
    .filter(Boolean);

  if (cleanedGroupIds.length === 0) {
    return null;
  }

  const orderedGroupIds = getOrderedUniqueGroupIds(lesson, cleanedGroupIds);

  if (orderedGroupIds.length !== new Set(cleanedGroupIds).size) {
    return null;
  }

  const questionIds = getQuestionIdsForGroups(lesson, orderedGroupIds);

  if (questionIds.length === 0) {
    return null;
  }

  const passageNumbers = getPassageNumbersForQuestions(lesson, questionIds);

  const compactRanges = orderedGroupIds
    .map((groupId) => {
      const group = lesson.questionGroups.find(
        (candidateGroup) => candidateGroup.id === groupId,
      );

      if (!group) return "";

      return formatQuestionRangeFromIds(lesson, group.questionIds, {
        compact: true,
      });
    })
    .filter(Boolean)
    .join(" + ");

  return {
    scopeId: `mixed-${orderedGroupIds.join("_")}`,
    scopeKind: "mixed",
    scopeLabel: `Mixed Practice · ${compactRanges}`,
    questionIds,
    passageNumbers,
    groupIds: orderedGroupIds,
  };
}

function createTypeScopeConfig(
  lesson: ReadingLesson,
  questionType: ReadingQuestionType,
): ReadingScopeConfig | null {
  const visibleQuestions = lesson.questions.filter(
    (question) => question.questionType === questionType,
  );

  if (visibleQuestions.length === 0) {
    return null;
  }

  const questionIds = visibleQuestions.map((question) => question.id);
  const passageNumbers = getPassageNumbersForQuestions(lesson, questionIds);
  const groupIds = getGroupIdsForQuestions(lesson, questionIds);

  return {
    scopeId: `type-${questionType.toLowerCase()}`,
    scopeKind: "type",
    scopeLabel: `${getQuestionTypeLabel(questionType)} · ${formatQuestionRangeFromQuestions(
      visibleQuestions,
      { compact: true },
    )}`,
    questionIds,
    passageNumbers,
    groupIds,
  };
}

function parseQuestionRange(payload: string) {
  const normalizedPayload = payload
    .trim()
    .toLowerCase()
    .replaceAll("question", "")
    .replaceAll("questions", "")
    .replaceAll("q", "")
    .replace(/\s+/g, "");

  const match = normalizedPayload.match(/^(\d+)[-–](\d+)$/);

  if (!match) {
    return null;
  }

  const start = Number(match[1]);
  const end = Number(match[2]);

  if (!Number.isFinite(start) || !Number.isFinite(end)) {
    return null;
  }

  const safeStart = Math.min(start, end);
  const safeEnd = Math.max(start, end);

  return {
    start: safeStart,
    end: safeEnd,
  };
}

function createRangeScopeConfig(
  lesson: ReadingLesson,
  payload: string,
): ReadingScopeConfig | null {
  const parsedRange = parseQuestionRange(payload);

  if (!parsedRange) {
    return null;
  }

  const visibleQuestions = lesson.questions.filter((question) => {
    const questionNumberMatched =
      question.questionNumber >= parsedRange.start &&
      question.questionNumber <= parsedRange.end;

    const questionIdMatched =
      question.id >= parsedRange.start && question.id <= parsedRange.end;

    return questionNumberMatched || questionIdMatched;
  });

  if (visibleQuestions.length === 0) {
    return null;
  }

  const questionIds = visibleQuestions.map((question) => question.id);
  const passageNumbers = getPassageNumbersForQuestions(lesson, questionIds);
  const groupIds = getGroupIdsForQuestions(lesson, questionIds);

  return {
    scopeId: `range-q${parsedRange.start}-${parsedRange.end}`,
    scopeKind: "range",
    scopeLabel: formatQuestionRangeFromQuestions(visibleQuestions),
    questionIds,
    passageNumbers,
    groupIds,
  };
}

function getScopeConfigFromRawScope(
  lesson: ReadingLesson,
  rawScopeValue: string | null,
): ReadingScopeConfig {
  const rawScope = normalizeScopeValue(rawScopeValue);

  if (!rawScope || rawScope === FULL_SCOPE_ID) {
    return createFullScopeConfig(lesson);
  }

  const { kind, payload } = splitScopeValue(rawScope);

  if (kind === "passage") {
    const passageNumber = Number(payload);
    const passageScopeConfig = createPassageScopeConfig(lesson, passageNumber);

    return passageScopeConfig ?? createFullScopeConfig(lesson);
  }

  if (kind === "group") {
    const groupScopeConfig = createGroupScopeConfig(lesson, payload);

    return groupScopeConfig ?? createFullScopeConfig(lesson);
  }

  if (kind === "mixed") {
    const mixedScopeConfig = createMixedScopeConfig(lesson, payload.split(","));

    return mixedScopeConfig ?? createFullScopeConfig(lesson);
  }

  if (kind === "type") {
    const normalizedQuestionType = payload.toUpperCase();

    if (!isReadingQuestionType(normalizedQuestionType)) {
      return createFullScopeConfig(lesson);
    }

    const typeScopeConfig = createTypeScopeConfig(
      lesson,
      normalizedQuestionType,
    );

    return typeScopeConfig ?? createFullScopeConfig(lesson);
  }

  if (kind === "range") {
    const rangeScopeConfig = createRangeScopeConfig(lesson, payload);

    return rangeScopeConfig ?? createFullScopeConfig(lesson);
  }

  return createFullScopeConfig(lesson);
}

function getParagraphPassageNumber({
  lesson,
  paragraph,
  paragraphIndex,
}: {
  lesson: ReadingLesson;
  paragraph: ReadingParagraph;
  paragraphIndex: number;
}) {

      if (typeof paragraph.passageNumber === "number") {
    return paragraph.passageNumber;
  }
  
  const rawText = [
    paragraph.id,
    paragraph.titleEn,
    paragraph.titleVi,
  ]
    .join(" ")
    .toLowerCase();

  const explicitPatterns = [
    /(?:^|[^a-z0-9])p\s*[-_ ]?\s*(\d+)(?:$|[^a-z0-9])/i,
    /passage\s*[-_ ]?\s*(\d+)/i,
    /bài\s*đọc\s*(\d+)/i,
    /bai\s*doc\s*(\d+)/i,
  ];

  for (const pattern of explicitPatterns) {
    const match = rawText.match(pattern);

    if (match?.[1]) {
      const parsedPassageNumber = Number(match[1]);

      if (Number.isFinite(parsedPassageNumber)) {
        return parsedPassageNumber;
      }
    }
  }

  const lessonPassageNumbers = getLessonPassageNumbers(lesson);

  if (lesson.paragraphs.length === lessonPassageNumbers.length) {
    const passageNumberByIndex = paragraphIndex + 1;

    if (lessonPassageNumbers.includes(passageNumberByIndex)) {
      return passageNumberByIndex;
    }
  }

  return null;
}

function setsHaveSameValues<T>(firstSet: Set<T>, secondSet: Set<T>) {
  if (firstSet.size !== secondSet.size) {
    return false;
  }

  for (const value of firstSet) {
    if (!secondSet.has(value)) {
      return false;
    }
  }

  return true;
}

function getVisibleParagraphs(
  lesson: ReadingLesson,
  passageNumbers: number[],
) {
  const selectedPassageNumberSet = new Set(passageNumbers);
  const allPassageNumberSet = new Set(getLessonPassageNumbers(lesson));

  if (
    selectedPassageNumberSet.size === 0 ||
    setsHaveSameValues(selectedPassageNumberSet, allPassageNumberSet)
  ) {
    return lesson.paragraphs;
  }

  const visibleParagraphs = lesson.paragraphs.filter((paragraph, index) => {
    const paragraphPassageNumber = getParagraphPassageNumber({
      lesson,
      paragraph,
      paragraphIndex: index,
    });

    return (
      typeof paragraphPassageNumber === "number" &&
      selectedPassageNumberSet.has(paragraphPassageNumber)
    );
  });

  return visibleParagraphs.length > 0 ? visibleParagraphs : lesson.paragraphs;
}

function getVisibleQuestionGroups(
  lesson: ReadingLesson,
  questionIds: number[],
): ReadingQuestionGroup[] {
  const questionIdSet = new Set(questionIds);
  const visibleGroups: ReadingQuestionGroup[] = [];

  lesson.questionGroups.forEach((group) => {
    const filteredQuestionIds = group.questionIds.filter((questionId) =>
      questionIdSet.has(questionId),
    );

    if (filteredQuestionIds.length === 0) {
      return;
    }

    const isFullGroup = filteredQuestionIds.length === group.questionIds.length;

    const nextGroup: ReadingQuestionGroup = {
      ...group,
      title: isFullGroup
        ? group.title
        : formatQuestionRangeFromIds(lesson, filteredQuestionIds),
      questionIds: filteredQuestionIds,
    };

    if (group.items) {
      nextGroup.items = group.items.filter((item) =>
        questionIdSet.has(item.questionId),
      );
    }

    if (group.summary) {
      nextGroup.summary = {
        ...group.summary,
        blanks: group.summary.blanks.filter((blank) =>
          questionIdSet.has(blank.questionId),
        ),
      };
    }

    visibleGroups.push(nextGroup);
  });

  return visibleGroups;
}

function getVisibleNavigatorItems(
  visibleQuestions: ReadingQuestion[],
): QuestionNavigatorItem[] {
  return visibleQuestions.map((question) => ({
    id: question.id,
    targetId: `question-${question.id}`,
    highlightQuestionId: question.id,
  }));
}

function normalizeScopeConfig(
  lesson: ReadingLesson,
  scopeConfig: ReadingScopeConfig,
): ReadingScopeConfig {
  const questionIds = getOrderedUniqueQuestionIds(
    lesson,
    scopeConfig.questionIds,
  );

  if (questionIds.length === 0) {
    return createFullScopeConfig(lesson);
  }

  const passageNumbers = getPassageNumbersForQuestions(lesson, questionIds);
  const groupIds = getGroupIdsForQuestions(lesson, questionIds);

  return {
    ...scopeConfig,
    questionIds,
    passageNumbers,
    groupIds,
    scopeLabel:
      scopeConfig.scopeLabel.trim() ||
      formatQuestionRangeFromIds(lesson, questionIds),
  };
}

export function getFullReadingScope(lesson: ReadingLesson): ResolvedReadingScope {
  return resolveReadingScopeFromConfig({
    lesson,
    scopeConfig: createFullScopeConfig(lesson),
  });
}

export function resolveReadingScopeFromSearchParams({
  lesson,
  searchParams,
}: {
  lesson: ReadingLesson;
  searchParams: SearchParamsLike;
}): ResolvedReadingScope {
  const scopeConfig = getScopeConfigFromRawScope(
    lesson,
    searchParams.get("scope"),
  );

  return resolveReadingScopeFromConfig({
    lesson,
    scopeConfig,
  });
}

export function resolveReadingScopeFromConfig({
  lesson,
  scopeConfig,
}: {
  lesson: ReadingLesson;
  scopeConfig: ReadingScopeConfig;
}): ResolvedReadingScope {
  const normalizedScopeConfig = normalizeScopeConfig(lesson, scopeConfig);
  const visibleQuestions = getQuestionsByIds(
    lesson,
    normalizedScopeConfig.questionIds,
  );

  return {
    scopeConfig: normalizedScopeConfig,
    visibleQuestions,
    visibleQuestionGroups: getVisibleQuestionGroups(
      lesson,
      normalizedScopeConfig.questionIds,
    ),
    visibleParagraphs: getVisibleParagraphs(
      lesson,
      normalizedScopeConfig.passageNumbers,
    ),
    visibleNavigatorItems: getVisibleNavigatorItems(visibleQuestions),
  };
}