import type {
  ReadingLesson,
  ReadingParagraph,
  ReadingQuestion,
} from "../../types/reading.types";

import {
  getReadingStudyData,
  type ReadingLessonWithStudyData,
} from "./readingStudyResolver";

import {
  diagnoseLessonAnswerLimits,
  type AnswerLimitDiagnostic,
} from "../reading/answerLimitIntegrity";
import {
  diagnoseLessonSentenceBreakdownCoverage,
  type SentenceBreakdownLessonCoverageDiagnostic,
} from "../reading/sentenceBreakdownIntegrity";
import {
  getSentenceHelpReadiness,
  type SentenceHelpReadiness,
} from "../reading/sentenceHelpReadiness";

export type LessonReadinessStatus = "ready" | "partial" | "missing";

export type LessonReadinessArea =
  | "exam"
  | "review"
  | "study"
  | "lexicon"
  | "automation";

export type LessonReadinessItem = {
  area: LessonReadinessArea;
  label: string;
  status: LessonReadinessStatus;
  message: string;
  missingCount?: number;
};

export type ReadingLessonReadinessMissing = {
  questionIdsWithoutAnswer: number[];
  questionIdsWithoutEvidence: number[];
  questionIdsWithoutExplanation: number[];

  passageNumbersWithoutMap: number[];
  passageNumbersWithoutBreakdown: number[];
  passageNumbersWithoutLexicon: number[];

  lexiconEntryIdsWithoutOccurrence: string[];
  lexiconEntryIdsWithoutPriority: string[];
  lexiconEntryIdsWithoutTransferValue: string[];

  questionIdsWithoutLearningMetadata: number[];
  // Question-specific review help (ReadingQuestion.learningReview) tracked
  // independently of questionIdsWithoutLearningMetadata above — basic
  // metadata (topic/subSkill/difficulty) is present on nearly every
  // question, so a combined check could never meaningfully surface a
  // missing learningReview. This is a "suggestion"-only signal (see
  // automationReady): its absence never affects examReady/reviewReady/
  // studyReady and never blocks lesson use.
  questionIdsWithoutReviewHelp: number[];
};


export type ReadingLessonReadinessActionPriority = "high" | "medium" | "low";

export type ReadingLessonReadinessAction = {
  id: string;
  priority: ReadingLessonReadinessActionPriority;
  title: string;
  description: string;
  targetArea: LessonReadinessArea;
  suggestedDataKey: string;
};

export type ReadingLessonReadiness = {
  lessonId: string;
  passageNumbers: number[];

  examReady: boolean;
  reviewReady: boolean;
  studyReady: boolean;
  lexiconReady: boolean;
  automationReady: boolean;

  overallStatus: LessonReadinessStatus;
  readinessScore: number;

  items: LessonReadinessItem[];
  missing: ReadingLessonReadinessMissing;
  // Answer-limit integrity diagnostics — the SAME AnswerLimitDiagnostic[]
  // validateReadingLesson maps into its own `errors`, produced by the one
  // shared engine (lib/reading/answerLimitIntegrity.ts's
  // diagnoseLessonAnswerLimits). Stored raw, not re-derived into separate
  // "missing"-style ID arrays, so there is exactly one representation of
  // answer-limit validity to keep in sync — buildReadingLessonReadinessIssues
  // maps these directly into teacher-facing issues, and examReady below
  // treats any error-severity entry as a blocker.
  answerLimitDiagnostics: AnswerLimitDiagnostic[];
  // Sentence breakdown coverage/integrity — the SAME diagnostic object
  // produced by the one shared engine (lib/reading/sentenceBreakdownIntegrity.ts's
  // diagnoseLessonSentenceBreakdownCoverage). Stored raw, not re-derived
  // into separate missingSentenceIds/orphanBreakdownIds/duplicate... arrays,
  // so there is exactly one representation of coverage/integrity to keep in
  // sync — buildReadingLessonReadinessIssues maps this directly into
  // teacher-facing issues. Teacher visibility only: no readiness boolean
  // below reads this field.
  sentenceBreakdownCoverage: SentenceBreakdownLessonCoverageDiagnostic;
  // Practice Sentence Help's own all-or-nothing readiness result, straight
  // from getSentenceHelpReadiness (lib/reading/sentenceHelpReadiness.ts)
  // — never reconstructed here. Exists so teacher-facing issues can explain
  // *why* Sentence Help is unavailable without recomputing its six checks a
  // second time. Sentence Help's product policy (all-or-nothing per lesson)
  // is untouched; this is visibility into an existing computed result, not
  // a new gate.
  sentenceHelpReadiness: SentenceHelpReadiness;
  warnings: string[];
  nextActions: ReadingLessonReadinessAction[];};

function isNonEmptyString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0;
}

function getParagraphPassageNumber(
  paragraph: ReadingParagraph,
  fallbackPassageNumber = 1,
) {
  return typeof paragraph.passageNumber === "number"
    ? paragraph.passageNumber
    : fallbackPassageNumber;
}

function getLessonPassageNumbers(lesson: ReadingLesson) {
  const fallbackPassageNumber =
    typeof lesson.passageNumber === "number" ? lesson.passageNumber : 1;

  const passageNumbers = lesson.paragraphs.map((paragraph) =>
    getParagraphPassageNumber(paragraph, fallbackPassageNumber),
  );

  return Array.from(new Set(passageNumbers)).sort((a, b) => a - b);
}

function getQuestionLabel(question: ReadingQuestion) {
  return question.questionNumber || question.id;
}

function questionHasAnswer(question: ReadingQuestion) {
  return isNonEmptyString(question.correctAnswer);
}

function questionHasEvidence(question: ReadingQuestion) {
  return (
    isNonEmptyString(question.evidence) ||
    isNonEmptyString(question.evidenceText) ||
    isNonEmptyString(question.displayEvidence)
  );
}

function questionHasExplanation(question: ReadingQuestion) {
  return (
    isNonEmptyString(question.explanationVi) ||
    Boolean(question.learningReview?.answerLogic?.vi) ||
    Boolean(question.learningReview?.answerLogic?.en)
  );
}

// Basic classification metadata only — see questionHasReviewHelpContent
// below for the independently-tracked learningReview signal this used to
// be folded into.
function questionHasLearningMetadata(question: ReadingQuestion) {
  return Boolean(
    question.topic || question.subSkill || question.difficulty,
  );
}

function hasLearningReviewText(value?: { en?: string; vi?: string }) {
  return Boolean(value?.en?.trim() || value?.vi?.trim());
}

// Whether ReadingQuestion.learningReview has any meaningfully authored
// content (Question-specific Help — see the Batch 3 audit). Independent
// of questionHasLearningMetadata: topic/subSkill/difficulty are present on
// nearly every question, so folding learningReview presence into that same
// check could never meaningfully surface a question that has basic
// metadata but no authored review help (the exact gap the audit found).
function questionHasReviewHelpContent(question: ReadingQuestion) {
  const reviewData = question.learningReview;

  if (!reviewData) return false;

  return Boolean(
    hasLearningReviewText(reviewData.questionFocus) ||
      hasLearningReviewText(reviewData.reason) ||
      hasLearningReviewText(reviewData.answerLogic) ||
      hasLearningReviewText(reviewData.readingTakeaway) ||
      reviewData.keywordBridge?.length ||
      reviewData.trapInsight ||
      hasLearningReviewText(reviewData.whatFooledYou) ||
      reviewData.optionCheck?.length ||
      reviewData.commonMistakeInsight,
  );
}

function getStatusFromRatio({
  readyCount,
  totalCount,
}: {
  readyCount: number;
  totalCount: number;
}): LessonReadinessStatus {
  if (totalCount === 0) return "missing";
  if (readyCount === totalCount) return "ready";
  if (readyCount > 0) return "partial";

  return "missing";
}

function getPassageNumbersWithoutMap({
  passageNumbers,
  mapPassageNumbers,
}: {
  passageNumbers: number[];
  mapPassageNumbers: number[];
}) {
  const mapPassageNumberSet = new Set(mapPassageNumbers);

  return passageNumbers.filter(
    (passageNumber) => !mapPassageNumberSet.has(passageNumber),
  );
}

function getPassageNumbersWithoutBreakdown({
  passageNumbers,
  breakdownPassageNumbers,
}: {
  passageNumbers: number[];
  breakdownPassageNumbers: number[];
}) {
  const breakdownPassageNumberSet = new Set(breakdownPassageNumbers);

  return passageNumbers.filter(
    (passageNumber) => !breakdownPassageNumberSet.has(passageNumber),
  );
}

function getPassageNumbersWithoutLexicon({
  passageNumbers,
  lexiconPassageNumbers,
}: {
  passageNumbers: number[];
  lexiconPassageNumbers: number[];
}) {
  const lexiconPassageNumberSet = new Set(lexiconPassageNumbers);

  return passageNumbers.filter(
    (passageNumber) => !lexiconPassageNumberSet.has(passageNumber),
  );
}

function getReadinessScore(items: LessonReadinessItem[]) {
  if (items.length === 0) return 0;

  const total = items.reduce((score, item) => {
    if (item.status === "ready") return score + 1;
    if (item.status === "partial") return score + 0.5;

    return score;
  }, 0);

  return Math.round((total / items.length) * 100);
}

function getOverallStatus(score: number): LessonReadinessStatus {
  if (score >= 85) return "ready";
  if (score >= 35) return "partial";

  return "missing";
}

function createWarning({
  condition,
  message,
}: {
  condition: boolean;
  message: string;
}) {
  return condition ? [message] : [];
}

function createNextActions({
  examReady,
  reviewReady,
  studyReady,
  lexiconReady,
  automationReady,
  questionIdsWithoutAnswer,
  questionIdsWithoutEvidence,
  questionIdsWithoutExplanation,
  passageNumbersWithoutMap,
  passageNumbersWithoutBreakdown,
  passageNumbersWithoutLexicon,
  lexiconEntryIdsWithoutOccurrence,
  questionIdsWithoutLearningMetadata,
  questionIdsWithoutReviewHelp,
  lexiconEntryIdsWithoutPriority,
  lexiconEntryIdsWithoutTransferValue,
}: {
  examReady: boolean;
  reviewReady: boolean;
  studyReady: boolean;
  lexiconReady: boolean;
  automationReady: boolean;
  questionIdsWithoutAnswer: number[];
  questionIdsWithoutEvidence: number[];
  questionIdsWithoutExplanation: number[];
  passageNumbersWithoutMap: number[];
  passageNumbersWithoutBreakdown: number[];
  passageNumbersWithoutLexicon: number[];
  lexiconEntryIdsWithoutOccurrence: string[];
  questionIdsWithoutLearningMetadata: number[];
  questionIdsWithoutReviewHelp: number[];
  lexiconEntryIdsWithoutPriority: string[];
  lexiconEntryIdsWithoutTransferValue: string[];
}): ReadingLessonReadinessAction[] {
  const actions: ReadingLessonReadinessAction[] = [];

  if (!examReady) {
    actions.push({
      id: "complete-core-lesson",
      priority: "high",
      title: "Complete the core reading lesson",
      description:
        questionIdsWithoutAnswer.length > 0
          ? `Add correct answers for ${questionIdsWithoutAnswer.length} question(s). Without answer keys, the system cannot score attempts.`
          : "Add passage text, question groups, questions, and answer keys so the lesson can run in Exam and Practice modes.",
      targetArea: "exam",
      suggestedDataKey: "lesson.paragraphs / lesson.questionGroups / lesson.questions[].correctAnswer",
    });
  }

  if (!reviewReady && questionIdsWithoutEvidence.length > 0) {
    actions.push({
      id: "add-question-evidence",
      priority: "high",
      title: "Add evidence for each question",
      description: `Add evidence text or evidence sentence links for ${questionIdsWithoutEvidence.length} question(s). This unlocks stronger Review Mode and post-submit Study Assist.`,
      targetArea: "review",
      suggestedDataKey:
        "questions[].evidence / questions[].evidenceText / questions[].evidenceSentenceIds",
    });
  }

  if (!reviewReady && questionIdsWithoutExplanation.length > 0) {
    actions.push({
      id: "add-question-explanations",
      priority: "medium",
      title: "Add answer explanations",
      description: `Add explanation data for ${questionIdsWithoutExplanation.length} question(s), especially why the correct answer is correct and why traps are wrong.`,
      targetArea: "review",
      suggestedDataKey:
        "questions[].explanationVi / questions[].learningReview.answerLogic",
    });
  }

  if (!studyReady && passageNumbersWithoutMap.length > 0) {
    actions.push({
      id: "add-passage-map",
      priority: "medium",
      title: "Add passage map / paragraph gist",
      description: `Add passage map items for passage(s): ${passageNumbersWithoutMap.join(
        ", ",
      )}. This helps learners understand paragraph purpose and overall passage flow.`,
      targetArea: "study",
      suggestedDataKey: "study.passageMaps",
    });
  }

  if (!studyReady && passageNumbersWithoutBreakdown.length > 0) {
    actions.push({
      id: "add-sentence-breakdowns",
      priority: "medium",
      title: "Add sentence breakdowns",
      description: `Add sentence breakdowns for passage(s): ${passageNumbersWithoutBreakdown.join(
        ", ",
      )}. Focus first on long sentences, evidence sentences, and sentences with difficult grammar.`,
      targetArea: "study",
      suggestedDataKey: "study.sentenceBreakdowns",
    });
  }

  if (!lexiconReady && passageNumbersWithoutLexicon.length > 0) {
    actions.push({
      id: "add-lexicon",
      priority: "medium",
      title: "Add lesson vocabulary",
      description: `Add lexicon entries for passage(s): ${passageNumbersWithoutLexicon.join(
        ", ",
      )}. Each item should include meaning, context, priority, transfer value, and passage occurrence.`,
      targetArea: "lexicon",
      suggestedDataKey: "study.lexicon",
    });
  }

  if (!lexiconReady && lexiconEntryIdsWithoutOccurrence.length > 0) {
    actions.push({
      id: "link-lexicon-occurrences",
      priority: "medium",
      title: "Link vocabulary to passage locations",
      description: `Fix ${lexiconEntryIdsWithoutOccurrence.length} vocab item(s) without passage occurrences. Vocab packs and Study Assist need paragraph/sentence links.`,
      targetArea: "lexicon",
      suggestedDataKey: "study.lexicon[].occurrences",
    });
  }

  if (!automationReady && questionIdsWithoutLearningMetadata.length > 0) {
    actions.push({
      id: "add-question-learning-metadata",
      priority: "low",
      title: "Add learning metadata to questions",
      description: `Add topic, subskill, or difficulty for ${questionIdsWithoutLearningMetadata.length} question(s). This improves analytics and recommendation logic.`,
      targetArea: "automation",
      suggestedDataKey:
        "questions[].topic / questions[].subSkill / questions[].difficulty",
    });
  }

  // Question-specific review help (learningReview) — tracked independently
  // of basic learning metadata above (see questionHasReviewHelpContent's
  // doc comment). A teacher may intentionally decide a question doesn't
  // need one; this is a low-priority suggestion, never a blocker.
  if (!automationReady && questionIdsWithoutReviewHelp.length > 0) {
    actions.push({
      id: "add-question-review-help",
      priority: "low",
      title: "Add question-specific review help",
      description: `Add learningReview content (question focus, reason, answer logic, trap insight, etc.) for ${questionIdsWithoutReviewHelp.length} question(s). Optional — some questions may not need it.`,
      targetArea: "automation",
      suggestedDataKey: "questions[].learningReview",
    });
  }

  if (
    !automationReady &&
    (lexiconEntryIdsWithoutPriority.length > 0 ||
      lexiconEntryIdsWithoutTransferValue.length > 0)
  ) {
    actions.push({
      id: "classify-lexicon-priority",
      priority: "low",
      title: "Classify vocabulary priority and transfer value",
      description:
        "Mark vocab items as essential/core/deep/optional and high/medium/low transfer value. This helps the system build better Essential/Core/Deep packs.",
      targetArea: "automation",
      suggestedDataKey:
        "study.lexicon[].learningPriority / study.lexicon[].transferValue",
    });
  }

  return actions.sort((firstAction, secondAction) => {
    const priorityWeight: Record<ReadingLessonReadinessActionPriority, number> =
      {
        high: 3,
        medium: 2,
        low: 1,
      };

    return (
      priorityWeight[secondAction.priority] -
      priorityWeight[firstAction.priority]
    );
  });
}

export function auditReadingLessonReadiness(
  lesson: ReadingLessonWithStudyData,
): ReadingLessonReadiness {
  const studyData = getReadingStudyData(lesson);
  const passageNumbers = getLessonPassageNumbers(lesson);

  const questionIdsWithoutAnswer = lesson.questions
    .filter((question) => !questionHasAnswer(question))
    .map(getQuestionLabel);

  const questionIdsWithoutEvidence = lesson.questions
    .filter((question) => !questionHasEvidence(question))
    .map(getQuestionLabel);

  const questionIdsWithoutExplanation = lesson.questions
    .filter((question) => !questionHasExplanation(question))
    .map(getQuestionLabel);

  const questionIdsWithoutLearningMetadata = lesson.questions
    .filter((question) => !questionHasLearningMetadata(question))
    .map(getQuestionLabel);

  const questionIdsWithoutReviewHelp = lesson.questions
    .filter((question) => !questionHasReviewHelpContent(question))
    .map(getQuestionLabel);

  // Answer-limit integrity — the same shared engine validateReadingLesson
  // uses (lib/reading/answerLimitIntegrity.ts). No word/number counting,
  // required-type membership, or config validation is reimplemented here.
  const answerLimitDiagnostics = diagnoseLessonAnswerLimits(lesson);
  const hasAnswerLimitBlockers = answerLimitDiagnostics.some(
    (diagnostic) => diagnostic.severity === "error",
  );

  // Sentence breakdown coverage/integrity — same shared engine
  // ReadingStudyPage's sentence chooser and Sentence Help's readiness gate
  // both already use (lib/reading/sentenceBreakdownIntegrity.ts). Real
  // sentence splitting and breakdown-target resolution are never
  // reimplemented here.
  const totalSentenceCountByParagraphId = new Map(
    studyData.passageMaps
      .filter(
        (item): item is typeof item & { totalSentenceCount: number } =>
          typeof item.totalSentenceCount === "number",
      )
      .map((item) => [item.paragraphId, item.totalSentenceCount]),
  );

  const sentenceBreakdownCoverage = diagnoseLessonSentenceBreakdownCoverage({
    lessonId: lesson.testId,
    paragraphs: lesson.paragraphs.map((paragraph) => ({
      id: paragraph.id,
      text: paragraph.text,
      declaredSentenceCount: totalSentenceCountByParagraphId.get(
        paragraph.id,
      ),
    })),
    breakdowns: studyData.sentenceBreakdowns.map((breakdown) => ({
      id: breakdown.id,
      paragraphId: breakdown.paragraphId,
      original: breakdown.original,
    })),
  });

  // Practice Sentence Help's own readiness result — reused as-is, never
  // reconstructed, so a teacher-facing "why is Sentence Help unavailable"
  // explanation can never drift from the actual gate Practice enforces.
  const sentenceHelpReadiness = getSentenceHelpReadiness({
    passageMaps: studyData.passageMaps,
    sentenceBreakdowns: studyData.sentenceBreakdowns,
    paragraphs: lesson.paragraphs,
  });

  const mapPassageNumbers = Array.from(
    new Set(studyData.passageMaps.map((item) => item.passageNumber)),
  );

  const breakdownPassageNumbers = Array.from(
    new Set(
      studyData.sentenceBreakdowns.map((item) => item.passageNumber),
    ),
  );

  const lexiconPassageNumbers = Array.from(
    new Set(
      studyData.lexicon.flatMap((entry) =>
        entry.occurrences.map((occurrence) => occurrence.passageNumber),
      ),
    ),
  );

  const passageNumbersWithoutMap = getPassageNumbersWithoutMap({
    passageNumbers,
    mapPassageNumbers,
  });

  const passageNumbersWithoutBreakdown = getPassageNumbersWithoutBreakdown({
    passageNumbers,
    breakdownPassageNumbers,
  });

  const passageNumbersWithoutLexicon = getPassageNumbersWithoutLexicon({
    passageNumbers,
    lexiconPassageNumbers,
  });

  const lexiconEntryIdsWithoutOccurrence = studyData.lexicon
    .filter((entry) => entry.occurrences.length === 0)
    .map((entry) => entry.id);

  const lexiconEntryIdsWithoutPriority = studyData.lexicon
    .filter((entry) => !entry.learningPriority)
    .map((entry) => entry.id);

  const lexiconEntryIdsWithoutTransferValue = studyData.lexicon
    .filter((entry) => !entry.transferValue)
    .map((entry) => entry.id);

  const examReady =
    lesson.paragraphs.length > 0 &&
    lesson.questions.length > 0 &&
    lesson.questionGroups.length > 0 &&
    questionIdsWithoutAnswer.length === 0 &&
    !hasAnswerLimitBlockers;

  const reviewReady =
    examReady &&
    questionIdsWithoutEvidence.length === 0 &&
    questionIdsWithoutExplanation.length === 0;

  const studyReady =
    passageNumbers.length > 0 &&
    passageNumbersWithoutMap.length === 0 &&
    passageNumbersWithoutBreakdown.length === 0;

  const lexiconReady =
    studyData.lexicon.length > 0 &&
    passageNumbersWithoutLexicon.length === 0 &&
    lexiconEntryIdsWithoutOccurrence.length === 0;

  const automationReady =
    reviewReady &&
    studyReady &&
    lexiconReady &&
    questionIdsWithoutLearningMetadata.length === 0 &&
    questionIdsWithoutReviewHelp.length === 0 &&
    lexiconEntryIdsWithoutPriority.length === 0 &&
    lexiconEntryIdsWithoutTransferValue.length === 0;

  const evidenceStatus = getStatusFromRatio({
    readyCount: lesson.questions.length - questionIdsWithoutEvidence.length,
    totalCount: lesson.questions.length,
  });

  const explanationStatus = getStatusFromRatio({
    readyCount: lesson.questions.length - questionIdsWithoutExplanation.length,
    totalCount: lesson.questions.length,
  });

  const metadataStatus = getStatusFromRatio({
    readyCount:
      lesson.questions.length - questionIdsWithoutLearningMetadata.length,
    totalCount: lesson.questions.length,
  });

  const reviewHelpStatus = getStatusFromRatio({
    readyCount: lesson.questions.length - questionIdsWithoutReviewHelp.length,
    totalCount: lesson.questions.length,
  });

  const items: LessonReadinessItem[] = [
    {
      area: "exam",
      label: "Exam / Practice Core",
      status: examReady ? "ready" : "missing",
      message: examReady
        ? "The lesson has passage text, question groups, questions, and answer keys."
        : "The lesson needs passage text, question groups, questions, and answer keys before it can run properly.",
      missingCount: questionIdsWithoutAnswer.length,
    },
    {
      area: "review",
      label: "Review Evidence",
      status:
        evidenceStatus === "ready" && explanationStatus === "ready"
          ? "ready"
          : evidenceStatus === "missing" && explanationStatus === "missing"
            ? "missing"
            : "partial",
      message:
        evidenceStatus === "ready" && explanationStatus === "ready"
          ? "Every question has evidence and explanation data."
          : "Some questions are missing evidence or explanation data.",
      missingCount:
        questionIdsWithoutEvidence.length + questionIdsWithoutExplanation.length,
    },
    {
      area: "study",
      label: "Study Mode",
      status: studyReady
        ? "ready"
        : studyData.passageMaps.length > 0 ||
            studyData.sentenceBreakdowns.length > 0
          ? "partial"
          : "missing",
      message: studyReady
        ? "The lesson has passage map and sentence breakdown support."
        : "Study Mode is incomplete because passage map or sentence breakdown data is missing.",
      missingCount:
        passageNumbersWithoutMap.length + passageNumbersWithoutBreakdown.length,
    },
    {
      area: "lexicon",
      label: "Lexicon / Vocab Pack",
      status: lexiconReady
        ? "ready"
        : studyData.lexicon.length > 0
          ? "partial"
          : "missing",
      message: lexiconReady
        ? "The lesson has vocabulary entries linked to passage locations."
        : "Lexicon support is incomplete or missing.",
      missingCount:
        passageNumbersWithoutLexicon.length +
        lexiconEntryIdsWithoutOccurrence.length,
    },
    {
      area: "automation",
      label: "Automation Metadata",
      status: automationReady
        ? "ready"
        : metadataStatus === "missing" && reviewHelpStatus === "missing"
          ? "missing"
          : "partial",
      message: automationReady
        ? "The lesson has enough data for mistake analytics, vocab packs, and future recommendation logic."
        : "Automation is limited because some metadata or question-specific review help is missing.",
      missingCount:
        questionIdsWithoutLearningMetadata.length +
        questionIdsWithoutReviewHelp.length +
        lexiconEntryIdsWithoutPriority.length +
        lexiconEntryIdsWithoutTransferValue.length,
    },
  ];

  const readinessScore = getReadinessScore(items);

  const warnings = [
    ...createWarning({
      condition: lesson.paragraphs.length === 0,
      message: "No passage paragraphs found.",
    }),
    ...createWarning({
      condition: lesson.questions.length === 0,
      message: "No questions found.",
    }),
    ...createWarning({
      condition: lesson.questionGroups.length === 0,
      message: "No question groups found.",
    }),
    ...createWarning({
      condition: questionIdsWithoutEvidence.length > 0,
      message: `${questionIdsWithoutEvidence.length} question(s) are missing evidence.`,
    }),
    ...createWarning({
      condition: studyData.passageMaps.length === 0,
      message: "No passage map data found.",
    }),
    ...createWarning({
      condition: studyData.sentenceBreakdowns.length === 0,
      message: "No sentence breakdown data found.",
    }),
    ...createWarning({
      condition: studyData.lexicon.length === 0,
      message: "No lexicon data found.",
    }),
  ];


    const nextActions = createNextActions({
    examReady,
    reviewReady,
    studyReady,
    lexiconReady,
    automationReady,

    questionIdsWithoutAnswer,
    questionIdsWithoutEvidence,
    questionIdsWithoutExplanation,

    passageNumbersWithoutMap,
    passageNumbersWithoutBreakdown,
    passageNumbersWithoutLexicon,

    lexiconEntryIdsWithoutOccurrence,

    questionIdsWithoutLearningMetadata,
    questionIdsWithoutReviewHelp,
    lexiconEntryIdsWithoutPriority,
    lexiconEntryIdsWithoutTransferValue,
  });

  return {
    lessonId: lesson.testId,
    passageNumbers,
    nextActions,
    examReady,
    reviewReady,
    studyReady,
    lexiconReady,
    automationReady,

    overallStatus: getOverallStatus(readinessScore),
    readinessScore,

    items,

    missing: {
      questionIdsWithoutAnswer,
      questionIdsWithoutEvidence,
      questionIdsWithoutExplanation,

      passageNumbersWithoutMap,
      passageNumbersWithoutBreakdown,
      passageNumbersWithoutLexicon,

      lexiconEntryIdsWithoutOccurrence,
      lexiconEntryIdsWithoutPriority,
      lexiconEntryIdsWithoutTransferValue,

      questionIdsWithoutLearningMetadata,
      questionIdsWithoutReviewHelp,
    },

    answerLimitDiagnostics,
    sentenceBreakdownCoverage,
    sentenceHelpReadiness,

    warnings,
  };
}