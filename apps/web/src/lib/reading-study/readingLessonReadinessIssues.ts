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
        "Add topic, subskill, or difficulty to improve analytics and recommendations.",
      suggestedDataKey:
        "questions[].topic / questions[].subSkill / questions[].difficulty",
      fixLabel: "Add metadata",
      anchorId: createAnchorId({
        area: "automation",
        locationType: "question",
        locationValue: questionId,
      }),
    });
  }

  // Question-specific review help (learningReview) — tracked independently
  // of basic learning metadata above, per the Batch 3 audit: topic/
  // subSkill/difficulty are present on nearly every question, so a
  // combined check could never meaningfully surface a missing
  // learningReview. Suggestion-severity only: a teacher may deliberately
  // decide a question doesn't need one, and this must never block exam,
  // review, or study readiness, or disable learner Help.
  //
  // One aggregated lesson-wide issue, not one row per question — mirrors
  // the sentence-breakdown-coverage aggregation below (same file, same
  // "many items share one underlying gap" shape). Nearly every question in
  // a lesson can lack learningReview at once (it is optional, authored
  // sparingly), and one-row-per-question would flood the teacher-facing
  // issue list with near-identical rows. Affected question numbers are
  // still fully available in the description text, not lost.
  if (readiness.missing.questionIdsWithoutReviewHelp.length > 0) {
    const missingReviewHelpQuestionIds = readiness.missing.questionIdsWithoutReviewHelp;

    issues.push({
      id: createIssueId({
        severity: "suggestion",
        area: "automation",
        locationType: "lesson",
        locationValue: readiness.lessonId,
        problem: "missing-review-help",
      }),
      severity: "suggestion",
      area: "automation",
      locationType: "lesson",
      locationLabel: "Whole lesson",
      title: `Question-specific review help is missing for ${missingReviewHelpQuestionIds.length} question(s)`,
      description: `No learningReview content (question focus, reason, answer logic, trap insight, etc.) is authored for question(s): ${missingReviewHelpQuestionIds.join(", ")}. Optional — some questions may not need it.`,
      suggestedDataKey: "questions[].learningReview",
      fixLabel: "Add review help",
      anchorId: createAnchorId({
        area: "automation",
        locationType: "lesson",
        locationValue: readiness.lessonId,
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

  // Sentence breakdown coverage/integrity — teacher VISIBILITY only. None
  // of this reads or influences studyReady/examReady/any publish gate;
  // readiness.sentenceBreakdownCoverage and readiness.sentenceHelpReadiness
  // are both computed once, upstream, by the shared engines
  // (lib/reading/sentenceBreakdownIntegrity.ts,
  // lib/reading/sentenceHelpReadiness.ts's getSentenceHelpReadiness) —
  // never recomputed or re-derived here, only shaped into issues.
  //
  // Aggregated lesson-wide, never per-sentence: a Kakapo-style 11/27 lesson
  // must produce ONE coverage item, not 16 missing-sentence cards. The
  // existing zero-coverage "Missing sentence breakdowns" issue above
  // (readiness.missing.passageNumbersWithoutBreakdown) already owns the
  // "this passage has no breakdown data at all" case — the aggregate
  // coverage item below only fires for PARTIAL coverage (some real
  // sentences covered, not all), so the two can never both fire for the
  // same "nothing authored yet" situation.
  {
    const coverage = readiness.sentenceBreakdownCoverage;
    const sentenceHelp = readiness.sentenceHelpReadiness;

    const orphanBreakdownIds = coverage.paragraphs.flatMap(
      (paragraph) => paragraph.unmatchedBreakdownIds,
    );

    const duplicateTargets = coverage.paragraphs.flatMap(
      (paragraph) => paragraph.duplicateTargets,
    );

    const ambiguousBreakdownIds = coverage.paragraphs.flatMap((paragraph) =>
      paragraph.ambiguousBreakdowns.map((item) => item.breakdownId),
    );

    const mismatchedParagraphIds = coverage.paragraphs
      .filter((paragraph) => paragraph.declaredSentenceCountMismatch)
      .map((paragraph) => paragraph.paragraphId);

    // "Meaningful authoring underway": at least one breakdown record is
    // doing SOMETHING in this lesson — resolving validly, or existing but
    // broken (orphan/duplicate/ambiguous). A lesson with zero breakdown
    // records anywhere has none of these, so this stays false and the
    // existing zero-coverage issue remains the only signal — exactly the
    // full-reading-test-demo case.
    const hasAnyBreakdownActivity =
      coverage.coveredSentenceCount > 0 ||
      orphanBreakdownIds.length > 0 ||
      duplicateTargets.length > 0 ||
      ambiguousBreakdownIds.length > 0;

    const isPartialCoverage =
      coverage.realSentenceCount > 0 &&
      coverage.coveredSentenceCount > 0 &&
      coverage.coveredSentenceCount < coverage.realSentenceCount;

    if (isPartialCoverage) {
      const remaining = coverage.realSentenceCount - coverage.coveredSentenceCount;

      // Partial coverage always implies Sentence Help isn't ready (full,
      // unambiguous coverage is one of its own requirements) — so this
      // note is never speculative. Folded into THIS item rather than a
      // second near-identical one, per the product decision that the two
      // facts should read as one coordinated message.
      const sentenceHelpNote = sentenceHelp.isReady
        ? ""
        : " Practice Sentence Help hints are currently unavailable because sentence coverage is incomplete.";

      issues.push({
        id: createIssueId({
          severity: "suggestion",
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
          problem: "partial-sentence-breakdown-coverage",
        }),
        severity: "suggestion",
        area: "study",
        locationType: "lesson",
        locationLabel: "Whole lesson",
        title: "Sentence breakdown coverage",
        description: `${coverage.coveredSentenceCount}/${coverage.realSentenceCount} sentences have authored breakdowns · ${remaining} remaining.${sentenceHelpNote}`,
        suggestedDataKey: "study.sentenceBreakdowns",
        fixLabel: "Add breakdowns",
        anchorId: createAnchorId({
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
        }),
      });
    }

    // Standalone Sentence Help status — only when it isn't already folded
    // into the partial-coverage item above, and only when there is
    // meaningful breakdown activity to explain (never merely because the
    // lesson has zero breakdown data at all; the existing zero-coverage
    // issue already covers that case on its own).
    if (!sentenceHelp.isReady && hasAnyBreakdownActivity && !isPartialCoverage) {
      issues.push({
        id: createIssueId({
          severity: "suggestion",
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
          problem: "sentence-help-unavailable",
        }),
        severity: "suggestion",
        area: "study",
        locationType: "lesson",
        locationLabel: "Whole lesson",
        title: "Practice Sentence Help hints unavailable",
        description: `Practice Sentence Help needs every paragraph to have declared, complete, unambiguous sentence coverage. ${
          sentenceHelp.reason ?? "One or more paragraphs are not yet ready."
        }`,
        suggestedDataKey:
          "study.sentenceBreakdowns / study.passageMaps[].totalSentenceCount",
        fixLabel: "Review sentence data",
        anchorId: createAnchorId({
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
        }),
      });
    }

    // Integrity conditions — genuinely different from coverage/availability
    // above: these mean authored data doesn't cleanly resolve, not merely
    // that enrichment is incomplete. Each category aggregates to exactly
    // one lesson-wide warning, never one card per breakdown/sentence.
    if (orphanBreakdownIds.length > 0) {
      issues.push({
        id: createIssueId({
          severity: "warning",
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
          problem: "unmatched-sentence-breakdowns",
        }),
        severity: "warning",
        area: "study",
        locationType: "lesson",
        locationLabel: "Whole lesson",
        title: `${orphanBreakdownIds.length} sentence breakdown${
          orphanBreakdownIds.length === 1 ? "" : "s"
        } do not match a current passage sentence`,
        description: `Breakdown(s) ${orphanBreakdownIds.join(
          ", ",
        )} do not match any current sentence in their paragraph. The passage may have been edited, or the breakdown text may need correction.`,
        suggestedDataKey: "study.sentenceBreakdowns[].original",
        fixLabel: "Review breakdowns",
        anchorId: createAnchorId({
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
        }),
      });
    }

    if (duplicateTargets.length > 0) {
      const duplicateBreakdownIds = duplicateTargets.flatMap(
        (target) => target.breakdownIds,
      );

      issues.push({
        id: createIssueId({
          severity: "warning",
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
          problem: "duplicate-sentence-breakdown-targets",
        }),
        severity: "warning",
        area: "study",
        locationType: "lesson",
        locationLabel: "Whole lesson",
        title: `${duplicateTargets.length} sentence${
          duplicateTargets.length === 1 ? "" : "s"
        } targeted by more than one breakdown`,
        description: `More than one breakdown resolves to the same sentence (${duplicateBreakdownIds.join(
          ", ",
        )}). Remove or correct the duplicate so the sentence has exactly one breakdown.`,
        suggestedDataKey: "study.sentenceBreakdowns",
        fixLabel: "Resolve duplicate",
        anchorId: createAnchorId({
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
        }),
      });
    }

    if (ambiguousBreakdownIds.length > 0) {
      issues.push({
        id: createIssueId({
          severity: "warning",
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
          problem: "ambiguous-sentence-breakdown-targets",
        }),
        severity: "warning",
        area: "study",
        locationType: "lesson",
        locationLabel: "Whole lesson",
        title: `${ambiguousBreakdownIds.length} sentence breakdown${
          ambiguousBreakdownIds.length === 1 ? "" : "s"
        } match more than one sentence`,
        description: `Breakdown(s) ${ambiguousBreakdownIds.join(
          ", ",
        )} match more than one identical sentence in their paragraph, so the system cannot tell which one was intended.`,
        suggestedDataKey: "study.sentenceBreakdowns[].original",
        fixLabel: "Disambiguate",
        anchorId: createAnchorId({
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
        }),
      });
    }

    if (mismatchedParagraphIds.length > 0) {
      issues.push({
        id: createIssueId({
          severity: "warning",
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
          problem: "sentence-count-mismatch",
        }),
        severity: "warning",
        area: "study",
        locationType: "lesson",
        locationLabel: "Whole lesson",
        title: `${mismatchedParagraphIds.length} paragraph${
          mismatchedParagraphIds.length === 1 ? "" : "s"
        } have a declared sentence count that does not match the passage text`,
        description: `Paragraph(s) ${mismatchedParagraphIds.join(
          ", ",
        )}: the declared totalSentenceCount does not match the real number of sentences in the passage text.`,
        suggestedDataKey: "study.passageMaps[].totalSentenceCount",
        fixLabel: "Fix sentence count",
        anchorId: createAnchorId({
          area: "study",
          locationType: "lesson",
          locationValue: readiness.lessonId,
        }),
      });
    }
  }

  return issues.sort(sortIssuesByAttentionPriority);
}