import type {
  LessonReadinessArea,
  ReadingLessonReadiness,
} from "./readingLessonReadiness";
import type { AnswerLimitDiagnosticCode } from "../reading/answerLimitIntegrity";

export type ReadingLessonReadinessIssueSeverity =
  | "blocker"
  | "warning"
  | "suggestion";

export type ReadingLessonReadinessIssueLocationType =
  | "lesson"
  | "passage"
  | "question"
  | "lexiconEntry"
  | "questionGroup";

export type ReadingLessonReadinessIssue = {
  id: string;
  severity: ReadingLessonReadinessIssueSeverity;
  area: LessonReadinessArea;
  locationType: ReadingLessonReadinessIssueLocationType;
  locationLabel: string;
  title: string;
  description: string;
  suggestedDataKey: string;
  fixLabel: string;
  anchorId: string;
};

export type ReadingLessonReadinessIssueStats = {
  total: number;
  blockers: number;
  warnings: number;
  suggestions: number;
};

function createAnchorId({
  area,
  locationType,
  locationValue,
}: {
  area: LessonReadinessArea;
  locationType: ReadingLessonReadinessIssueLocationType;
  locationValue: string | number;
}) {
  return `teacher-${area}-${locationType}-${String(locationValue)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}`;
}

function createIssueId({
  severity,
  area,
  locationType,
  locationValue,
  problem,
}: {
  severity: ReadingLessonReadinessIssueSeverity;
  area: LessonReadinessArea;
  locationType: ReadingLessonReadinessIssueLocationType;
  locationValue: string | number;
  problem: string;
}) {
  return `${severity}:${area}:${locationType}:${String(
    locationValue,
  )}:${problem}`;
}

function getQuestionLocationLabel(questionId: number) {
  return `Question ${questionId}`;
}

function getPassageLocationLabel(passageNumber: number) {
  return `Passage ${passageNumber}`;
}

function getLexiconLocationLabel(entryId: string) {
  return `Vocab · ${entryId}`;
}

function getQuestionGroupLocationLabel(groupId: string) {
  return `Group ${groupId}`;
}

// Title/fixLabel text per AnswerLimitDiagnostic code — the only per-code
// mapping this file owns; WHETHER a diagnostic exists, and what its
// description/groupId/questionId are, comes straight from the shared
// engine's own AnswerLimitDiagnostic, never recomputed here.
function getAnswerLimitIssueTitle(code: AnswerLimitDiagnosticCode) {
  if (code === "REQUIRED_LIMIT_MISSING") return "Answer limit required";
  if (code === "INVALID_LIMIT_CONFIG") return "Answer limit configuration invalid";
  if (code === "ANSWER_EXCEEDS_WORD_ALLOWANCE") return "Answer exceeds word limit";
  if (code === "ANSWER_EXCEEDS_NUMBER_ALLOWANCE") return "Answer exceeds number limit";

  return "Answer must be number-only";
}

function getAnswerLimitIssueFixLabel(code: AnswerLimitDiagnosticCode) {
  if (code === "REQUIRED_LIMIT_MISSING") return "Set answer limit";
  if (code === "INVALID_LIMIT_CONFIG") return "Fix answer limit";

  return "Fix answer or limit";
}

function sortIssuesByAttentionPriority(
  firstIssue: ReadingLessonReadinessIssue,
  secondIssue: ReadingLessonReadinessIssue,
) {
  const severityWeight: Record<ReadingLessonReadinessIssueSeverity, number> = {
    blocker: 3,
    warning: 2,
    suggestion: 1,
  };

  const areaWeight: Record<LessonReadinessArea, number> = {
    exam: 5,
    review: 4,
    study: 3,
    lexicon: 2,
    automation: 1,
  };

  const severityDifference =
    severityWeight[secondIssue.severity] - severityWeight[firstIssue.severity];

  if (severityDifference !== 0) return severityDifference;

  const areaDifference =
    areaWeight[secondIssue.area] - areaWeight[firstIssue.area];

  if (areaDifference !== 0) return areaDifference;

  return firstIssue.locationLabel.localeCompare(secondIssue.locationLabel);
}

export function getReadingLessonReadinessIssueStats(
  issues: ReadingLessonReadinessIssue[],
): ReadingLessonReadinessIssueStats {
  return {
    total: issues.length,
    blockers: issues.filter((issue) => issue.severity === "blocker").length,
    warnings: issues.filter((issue) => issue.severity === "warning").length,
    suggestions: issues.filter((issue) => issue.severity === "suggestion")
      .length,
  };
}

export function buildReadingLessonReadinessIssues(
  readiness: ReadingLessonReadiness,
): ReadingLessonReadinessIssue[] {
  const issues: ReadingLessonReadinessIssue[] = [];

  for (const questionId of readiness.missing.questionIdsWithoutAnswer) {
    issues.push({
      id: createIssueId({
        severity: "blocker",
        area: "exam",
        locationType: "question",
        locationValue: questionId,
        problem: "missing-answer-key",
      }),
      severity: "blocker",
      area: "exam",
      locationType: "question",
      locationLabel: getQuestionLocationLabel(questionId),
      title: "Missing answer key",
      description:
        "This question cannot be scored until a correct answer is provided.",
      suggestedDataKey: "questions[].correctAnswer",
      fixLabel: "Add answer",
      anchorId: createAnchorId({
        area: "exam",
        locationType: "question",
        locationValue: questionId,
      }),
    });
  }

  for (const questionId of readiness.missing.questionIdsWithoutEvidence) {
    issues.push({
      id: createIssueId({
        severity: "warning",
        area: "review",
        locationType: "question",
        locationValue: questionId,
        problem: "missing-evidence",
      }),
      severity: "warning",
      area: "review",
      locationType: "question",
      locationLabel: getQuestionLocationLabel(questionId),
      title: "Missing evidence",
      description:
        "Review Mode and post-submit Study Assist need evidence to explain why the answer is correct.",
      suggestedDataKey:
        "questions[].evidence / questions[].evidenceText / questions[].evidenceSentenceIds",
      fixLabel: "Add evidence",
      anchorId: createAnchorId({
        area: "review",
        locationType: "question",
        locationValue: questionId,
      }),
    });
  }

  for (const questionId of readiness.missing.questionIdsWithoutExplanation) {
    issues.push({
      id: createIssueId({
        severity: "warning",
        area: "review",
        locationType: "question",
        locationValue: questionId,
        problem: "missing-explanation",
      }),
      severity: "warning",
      area: "review",
      locationType: "question",
      locationLabel: getQuestionLocationLabel(questionId),
      title: "Missing explanation",
      description:
        "Learners can see the answer, but they will not fully understand the reasoning without explanation data.",
      suggestedDataKey:
        "questions[].explanationVi / questions[].learningReview.answerLogic",
      fixLabel: "Add explanation",
      anchorId: createAnchorId({
        area: "review",
        locationType: "question",
        locationValue: questionId,
      }),
    });
  }

  for (const passageNumber of readiness.missing.passageNumbersWithoutMap) {
    issues.push({
      id: createIssueId({
        severity: "warning",
        area: "study",
        locationType: "passage",
        locationValue: passageNumber,
        problem: "missing-passage-map",
      }),
      severity: "warning",
      area: "study",
      locationType: "passage",
      locationLabel: getPassageLocationLabel(passageNumber),
      title: "Missing passage map",
      description:
        "Study Mode needs paragraph gist and writer-move data to help learners understand passage flow quickly.",
      suggestedDataKey: "study.passageMaps",
      fixLabel: "Add map",
      anchorId: createAnchorId({
        area: "study",
        locationType: "passage",
        locationValue: passageNumber,
      }),
    });
  }

  for (const passageNumber of readiness.missing
    .passageNumbersWithoutBreakdown) {
    issues.push({
      id: createIssueId({
        severity: "warning",
        area: "study",
        locationType: "passage",
        locationValue: passageNumber,
        problem: "missing-sentence-breakdowns",
      }),
      severity: "warning",
      area: "study",
      locationType: "passage",
      locationLabel: getPassageLocationLabel(passageNumber),
      title: "Missing sentence breakdowns",
      description:
        "Study Assist cannot explain difficult sentences until breakdown data is added.",
      suggestedDataKey: "study.sentenceBreakdowns",
      fixLabel: "Add breakdowns",
      anchorId: createAnchorId({
        area: "study",
        locationType: "passage",
        locationValue: passageNumber,
      }),
    });
  }

  for (const passageNumber of readiness.missing.passageNumbersWithoutLexicon) {
    issues.push({
      id: createIssueId({
        severity: "warning",
        area: "lexicon",
        locationType: "passage",
        locationValue: passageNumber,
        problem: "missing-lexicon",
      }),
      severity: "warning",
      area: "lexicon",
      locationType: "passage",
      locationLabel: getPassageLocationLabel(passageNumber),
      title: "Missing lexicon",
      description:
        "Vocabulary cards and vocab packs need lesson-linked lexicon entries.",
      suggestedDataKey: "study.lexicon",
      fixLabel: "Add vocab",
      anchorId: createAnchorId({
        area: "lexicon",
        locationType: "passage",
        locationValue: passageNumber,
      }),
    });
  }

  for (const entryId of readiness.missing.lexiconEntryIdsWithoutOccurrence) {
    issues.push({
      id: createIssueId({
        severity: "warning",
        area: "lexicon",
        locationType: "lexiconEntry",
        locationValue: entryId,
        problem: "missing-occurrence",
      }),
      severity: "warning",
      area: "lexicon",
      locationType: "lexiconEntry",
      locationLabel: getLexiconLocationLabel(entryId),
      title: "Vocab item is not linked to passage",
      description:
        "This vocabulary item exists, but the system does not know where it appears in the passage.",
      suggestedDataKey: "study.lexicon[].occurrences",
      fixLabel: "Link vocab",
      anchorId: createAnchorId({
        area: "lexicon",
        locationType: "lexiconEntry",
        locationValue: entryId,
      }),
    });
  }

  for (const questionId of readiness.missing.questionIdsWithoutLearningMetadata) {
    issues.push({
      id: createIssueId({
        severity: "suggestion",
        area: "automation",
        locationType: "question",
        locationValue: questionId,
        problem: "missing-learning-metadata",
      }),
      severity: "suggestion",
      area: "automation",
      locationType: "question",
      locationLabel: getQuestionLocationLabel(questionId),
      title: "Missing learning metadata",
      description:
        "Add topic, subskill, difficulty, keyword bridge, or trap insight to improve analytics and recommendations.",
      suggestedDataKey:
        "questions[].topic / questions[].subSkill / questions[].difficulty / questions[].learningReview",
      fixLabel: "Add metadata",
      anchorId: createAnchorId({
        area: "automation",
        locationType: "question",
        locationValue: questionId,
      }),
    });
  }

  for (const entryId of readiness.missing.lexiconEntryIdsWithoutPriority) {
    issues.push({
      id: createIssueId({
        severity: "suggestion",
        area: "automation",
        locationType: "lexiconEntry",
        locationValue: entryId,
        problem: "missing-priority",
      }),
      severity: "suggestion",
      area: "automation",
      locationType: "lexiconEntry",
      locationLabel: getLexiconLocationLabel(entryId),
      title: "Missing vocab priority",
      description:
        "Classify this item as essential, core, deep, or optional so vocab packs can rank it properly.",
      suggestedDataKey: "study.lexicon[].learningPriority",
      fixLabel: "Set priority",
      anchorId: createAnchorId({
        area: "automation",
        locationType: "lexiconEntry",
        locationValue: entryId,
      }),
    });
  }

  for (const entryId of readiness.missing.lexiconEntryIdsWithoutTransferValue) {
    issues.push({
      id: createIssueId({
        severity: "suggestion",
        area: "automation",
        locationType: "lexiconEntry",
        locationValue: entryId,
        problem: "missing-transfer-value",
      }),
      severity: "suggestion",
      area: "automation",
      locationType: "lexiconEntry",
      locationLabel: getLexiconLocationLabel(entryId),
      title: "Missing transfer value",
      description:
        "Mark whether this vocabulary item is high, medium, or low transfer value for future IELTS use.",
      suggestedDataKey: "study.lexicon[].transferValue",
      fixLabel: "Set transfer",
      anchorId: createAnchorId({
        area: "automation",
        locationType: "lexiconEntry",
        locationValue: entryId,
      }),
    });
  }

  // Answer-limit integrity — one issue per AnswerLimitDiagnostic, a direct
  // 1:1 mapping (never fan-out, never re-derived from readiness.missing).
  // Group-level diagnostics (a required/invalid answerLimit on the group
  // itself) use the new "questionGroup" locationType; per-question
  // diagnostics (an actual correctAnswer violating an otherwise-valid
  // limit) use the existing "question" locationType, exactly like the
  // missing-answer-key issues above.
  readiness.answerLimitDiagnostics.forEach((diagnostic) => {
    const isGroupLevel =
      diagnostic.code === "REQUIRED_LIMIT_MISSING" ||
      diagnostic.code === "INVALID_LIMIT_CONFIG";

    const locationType = isGroupLevel ? "questionGroup" : "question";
    const locationValue = isGroupLevel
      ? diagnostic.groupId
      : (diagnostic.questionNumber ?? diagnostic.questionId ?? diagnostic.groupId);
    const locationLabel = isGroupLevel
      ? getQuestionGroupLocationLabel(diagnostic.groupId)
      : getQuestionLocationLabel(
          diagnostic.questionNumber ?? diagnostic.questionId ?? 0,
        );

    issues.push({
      id: createIssueId({
        severity: "blocker",
        area: "exam",
        locationType,
        locationValue,
        problem: diagnostic.code.toLowerCase(),
      }),
      severity: "blocker",
      area: "exam",
      locationType,
      locationLabel,
      title: getAnswerLimitIssueTitle(diagnostic.code),
      description: diagnostic.message,
      suggestedDataKey: isGroupLevel
        ? "questionGroups[].answerLimit"
        : "questions[].correctAnswer",
      fixLabel: getAnswerLimitIssueFixLabel(diagnostic.code),
      anchorId: createAnchorId({ area: "exam", locationType, locationValue }),
    });
  });

  return issues.sort(sortIssuesByAttentionPriority);
}