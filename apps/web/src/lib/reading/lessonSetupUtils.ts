import type {
  ReadingLesson,
  ReadingQuestion,
  ReadingQuestionType,
} from "../../types/reading.types";

export type ReadingSetupScopeKind =
  | "full"
  | "passage"
  | "type"
  | "group"
  | "range";

export type ReadingQuestionSection = {
  id: string;
  title: string;
  passageNumber: number;
  questionType: ReadingQuestionType;
  questionIds: number[];
  questionNumberStart: number;
  questionNumberEnd: number;
  questionCount: number;
  rangeLabel: string;
  typeLabel: string;
};

export type ReadingPassageSetupSection = {
  passageNumber: number;
  title: string;
  questionIds: number[];
  questionCount: number;
  sections: ReadingQuestionSection[];
};

export type ReadingScopeOption = {
  id: string;
  kind: ReadingSetupScopeKind;
  label: string;
  description: string;
  hrefValue: string;
  questionIds: number[];
  questionCount: number;
  questionType?: ReadingQuestionType;
  passageNumber?: number;
};

export type ReadingLessonSetupSummary = {
  passageCount: number;
  questionCount: number;
  suggestedMinutes: number;
  practiceTimeOptions: number[];
  questionSections: ReadingQuestionSection[];
  passageSections: ReadingPassageSetupSection[];
  scopeOptions: ReadingScopeOption[];
};

const QUESTION_TYPE_LABELS: Record<ReadingQuestionType, string> = {
  TRUE_FALSE_NOT_GIVEN: "TRUE/FALSE/NOT GIVEN",
  YES_NO_NOT_GIVEN: "YES/NO/NOT GIVEN",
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

function sortQuestionsByNumber(questions: ReadingQuestion[]) {
  return [...questions].sort(
    (firstQuestion, secondQuestion) =>
      firstQuestion.questionNumber - secondQuestion.questionNumber,
  );
}

function getQuestionById(questions: ReadingQuestion[], questionId: number) {
  return questions.find((question) => question.id === questionId);
}

function getQuestionNumberById(
  questions: ReadingQuestion[],
  questionId: number,
) {
  return getQuestionById(questions, questionId)?.questionNumber;
}

function getQuestionPassageNumberById(
  lesson: ReadingLesson,
  questionId: number,
) {
  const question = getQuestionById(lesson.questions, questionId) as
    | (ReadingQuestion & { passageNumber?: number })
    | undefined;

  if (typeof question?.passageNumber === "number" && question.passageNumber > 0) {
    return question.passageNumber;
  }

  if (typeof lesson.passageNumber === "number" && lesson.passageNumber > 0) {
    return lesson.passageNumber;
  }

  return 1;
}

function getGroupPassageNumber(lesson: ReadingLesson, questionIds: number[]) {
  const passageNumbers = questionIds
    .map((questionId) => getQuestionPassageNumberById(lesson, questionId))
    .filter((passageNumber) => passageNumber > 0);

  if (passageNumbers.length === 0) return 1;

  return Math.min(...passageNumbers);
}

export function formatReadingQuestionType(questionType: ReadingQuestionType) {
  return QUESTION_TYPE_LABELS[questionType] ?? questionType;
}

export function getQuestionRangeLabel(start: number, end: number) {
  if (start === end) return `Q${start}`;

  return `Q${start}–${end}`;
}

export function getLessonQuestionCount(lesson: ReadingLesson) {
  return lesson.questions.length;
}

// Distinct questionType values, in first-appearance (reading) order — the
// single source of truth for "how many/which question types does this
// lesson actually have." Reused by getLessonScopeOptions below and by the
// Reading listing card (readingListingMetadata.ts), so the two never
// disagree on what counts as a lesson's type list.
export function getLessonDistinctQuestionTypes(
  lesson: ReadingLesson,
): ReadingQuestionType[] {
  const seen = new Set<ReadingQuestionType>();
  const orderedTypes: ReadingQuestionType[] = [];

  for (const question of lesson.questions) {
    if (!seen.has(question.questionType)) {
      seen.add(question.questionType);
      orderedTypes.push(question.questionType);
    }
  }

  return orderedTypes;
}

export function getLessonPassageCount(lesson: ReadingLesson) {
  const questionPassageNumbers = lesson.questions
    .map((question) => {
      const questionWithPassage = question as ReadingQuestion & {
        passageNumber?: number;
      };

      return questionWithPassage.passageNumber;
    })
    .filter(
      (passageNumber): passageNumber is number =>
        typeof passageNumber === "number" && passageNumber > 0,
    );

  if (questionPassageNumbers.length > 0) {
    return Math.max(...questionPassageNumbers);
  }

  const groupPassageNumbers = lesson.questionGroups
    .map((group) => {
      const groupWithPassage = group as { passageNumber?: number };

      return groupWithPassage.passageNumber;
    })
    .filter(
      (passageNumber): passageNumber is number =>
        typeof passageNumber === "number" && passageNumber > 0,
    );

  if (groupPassageNumbers.length > 0) {
    return Math.max(...groupPassageNumbers);
  }

  if (typeof lesson.passageNumber === "number" && lesson.passageNumber > 0) {
    return lesson.passageNumber;
  }

  return 1;
}

export function getSuggestedMinutes(lesson: ReadingLesson) {
  if (
    typeof lesson.estimatedTimeMinutes === "number" &&
    lesson.estimatedTimeMinutes > 0
  ) {
    return Math.max(30, lesson.estimatedTimeMinutes);
  }

  const passageCount = getLessonPassageCount(lesson);

  return Math.max(30, passageCount * 30);
}

export function getPracticeTimeOptions(suggestedMinutes: number) {
  const safeSuggestedMinutes = Math.min(
    180,
    Math.max(10, Math.round(suggestedMinutes)),
  );

  const options = new Set<number>();

  options.add(Math.max(10, safeSuggestedMinutes - 15));
  options.add(safeSuggestedMinutes);
  options.add(Math.min(180, safeSuggestedMinutes + 15));

  options.add(10);
  options.add(15);
  options.add(30);
  options.add(45);
  options.add(60);

  if (safeSuggestedMinutes >= 45) {
    options.add(75);
    options.add(90);
  }

  if (safeSuggestedMinutes >= 60) {
    options.add(120);
  }

  if (safeSuggestedMinutes >= 90) {
    options.add(150);
    options.add(180);
  }

  return [...options].sort(
    (firstOption, secondOption) => firstOption - secondOption,
  );
}

export function getQuestionSectionsFromGroups(lesson: ReadingLesson) {
  const sections: ReadingQuestionSection[] = [];

  for (const group of lesson.questionGroups) {
    const questionIds = group.questionIds.filter((questionId) =>
      lesson.questions.some((question) => question.id === questionId),
    );

    if (questionIds.length === 0) continue;

    const questionNumbers = questionIds
      .map((questionId) => getQuestionNumberById(lesson.questions, questionId))
      .filter(
        (questionNumber): questionNumber is number =>
          typeof questionNumber === "number",
      )
      .sort((firstNumber, secondNumber) => firstNumber - secondNumber);

    if (questionNumbers.length === 0) continue;

    const questionNumberStart = questionNumbers[0];
    const questionNumberEnd = questionNumbers[questionNumbers.length - 1];

    const groupWithPassage = group as { passageNumber?: number };

    const passageNumber =
      typeof groupWithPassage.passageNumber === "number" &&
      groupWithPassage.passageNumber > 0
        ? groupWithPassage.passageNumber
        : getGroupPassageNumber(lesson, questionIds);

    sections.push({
      id: group.id,
      title: group.title,
      passageNumber,
      questionType: group.questionType,
      questionIds,
      questionNumberStart,
      questionNumberEnd,
      questionCount: questionIds.length,
      rangeLabel: getQuestionRangeLabel(questionNumberStart, questionNumberEnd),
      typeLabel: formatReadingQuestionType(group.questionType),
    });
  }

  return sections.sort(
    (firstSection, secondSection) =>
      firstSection.passageNumber - secondSection.passageNumber ||
      firstSection.questionNumberStart - secondSection.questionNumberStart,
  );
}

export function getQuestionSectionsFromQuestionTypes(
  lesson: ReadingLesson,
  questions: ReadingQuestion[],
) {
  const sortedQuestions = sortQuestionsByNumber(questions);
  const sections: ReadingQuestionSection[] = [];

  for (const question of sortedQuestions) {
    const questionWithPassage = question as ReadingQuestion & {
      passageNumber?: number;
    };

    const passageNumber =
      typeof questionWithPassage.passageNumber === "number" &&
      questionWithPassage.passageNumber > 0
        ? questionWithPassage.passageNumber
        : lesson.passageNumber ?? 1;

    const lastSection = sections[sections.length - 1];

    if (
      lastSection &&
      lastSection.questionType === question.questionType &&
      lastSection.passageNumber === passageNumber
    ) {
      lastSection.questionIds.push(question.id);
      lastSection.questionNumberEnd = question.questionNumber;
      lastSection.questionCount = lastSection.questionIds.length;
      lastSection.rangeLabel = getQuestionRangeLabel(
        lastSection.questionNumberStart,
        lastSection.questionNumberEnd,
      );
      continue;
    }

    sections.push({
      id: `type-range-${question.questionNumber}`,
      title: formatReadingQuestionType(question.questionType),
      passageNumber,
      questionType: question.questionType,
      questionIds: [question.id],
      questionNumberStart: question.questionNumber,
      questionNumberEnd: question.questionNumber,
      questionCount: 1,
      rangeLabel: getQuestionRangeLabel(
        question.questionNumber,
        question.questionNumber,
      ),
      typeLabel: formatReadingQuestionType(question.questionType),
    });
  }

  return sections;
}

export function getLessonQuestionSections(lesson: ReadingLesson) {
  const groupSections = getQuestionSectionsFromGroups(lesson);

  if (groupSections.length > 0) return groupSections;

  return getQuestionSectionsFromQuestionTypes(lesson, lesson.questions);
}

export function getLessonPassageSections(lesson: ReadingLesson) {
  const questionSections = getLessonQuestionSections(lesson);
  const passageCount = getLessonPassageCount(lesson);
  const passageSections: ReadingPassageSetupSection[] = [];

  for (let passageNumber = 1; passageNumber <= passageCount; passageNumber += 1) {
    const sections = questionSections.filter(
      (section) => section.passageNumber === passageNumber,
    );

    if (sections.length === 0 && passageNumber !== 1) continue;

    const questionIds =
      sections.length > 0
        ? sections.flatMap((section) => section.questionIds)
        : lesson.questions.map((question) => question.id);

    passageSections.push({
      passageNumber,
      title: `Passage ${passageNumber}`,
      questionIds,
      questionCount: questionIds.length,
      sections,
    });
  }

  if (passageSections.length > 0) return passageSections;

  return [
    {
      passageNumber: 1,
      title: "Passage 1",
      questionIds: lesson.questions.map((question) => question.id),
      questionCount: lesson.questions.length,
      sections: questionSections,
    },
  ];
}

export function getQuestionIdsForPassage(
  lesson: ReadingLesson,
  passageNumber: number,
) {
  const passageSections = getLessonPassageSections(lesson);
  const targetPassage = passageSections.find(
    (passageSection) => passageSection.passageNumber === passageNumber,
  );

  return targetPassage?.questionIds ?? [];
}

export function getLessonScopeOptions(lesson: ReadingLesson) {
  const scopeOptions: ReadingScopeOption[] = [];

  const allQuestionIds = lesson.questions.map((question) => question.id);
  const questionCount = allQuestionIds.length;
  const passageSections = getLessonPassageSections(lesson);
  const questionSections = getLessonQuestionSections(lesson);

  scopeOptions.push({
    id: "scope-full",
    kind: "full",
    label: "Full lesson",
    description: `${questionCount} questions across ${passageSections.length} passage${
      passageSections.length > 1 ? "s" : ""
    }.`,
    hrefValue: "full",
    questionIds: allQuestionIds,
    questionCount,
  });

  for (const passageSection of passageSections) {
    scopeOptions.push({
      id: `scope-passage-${passageSection.passageNumber}`,
      kind: "passage",
      label: `Passage ${passageSection.passageNumber}`,
      description: `${passageSection.questionCount} questions from Passage ${passageSection.passageNumber}.`,
      hrefValue: `passage:${passageSection.passageNumber}`,
      questionIds: passageSection.questionIds,
      questionCount: passageSection.questionCount,
      passageNumber: passageSection.passageNumber,
    });
  }

  const questionTypes = getLessonDistinctQuestionTypes(lesson);

  for (const questionType of questionTypes) {
    const typeQuestionIds = lesson.questions
      .filter((question) => question.questionType === questionType)
      .map((question) => question.id);

    scopeOptions.push({
      id: `scope-type-${questionType}`,
      kind: "type",
      label: formatReadingQuestionType(questionType),
      description: `${typeQuestionIds.length} questions of this type.`,
      hrefValue: `type:${questionType}`,
      questionIds: typeQuestionIds,
      questionCount: typeQuestionIds.length,
      questionType,
    });
  }

  for (const section of questionSections) {
    scopeOptions.push({
      id: `scope-group-${section.id}`,
      kind: "group",
      label: `${section.rangeLabel} · ${section.typeLabel}`,
      description: section.title,
      hrefValue: `group:${section.id}`,
      questionIds: section.questionIds,
      questionCount: section.questionCount,
      questionType: section.questionType,
      passageNumber: section.passageNumber,
    });
  }

  return scopeOptions;
}

export function getLessonSetupSummary(
  lesson: ReadingLesson,
): ReadingLessonSetupSummary {
  const passageCount = getLessonPassageCount(lesson);
  const questionCount = getLessonQuestionCount(lesson);
  const suggestedMinutes = getSuggestedMinutes(lesson);
  const practiceTimeOptions = getPracticeTimeOptions(suggestedMinutes);
  const questionSections = getLessonQuestionSections(lesson);
  const passageSections = getLessonPassageSections(lesson);
  const scopeOptions = getLessonScopeOptions(lesson);

  return {
    passageCount,
    questionCount,
    suggestedMinutes,
    practiceTimeOptions,
    questionSections,
    passageSections,
    scopeOptions,
  };
}