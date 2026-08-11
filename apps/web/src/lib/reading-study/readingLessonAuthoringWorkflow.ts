import {
  auditReadingLessonReadiness,
  type ReadingLessonReadiness,
  type ReadingLessonReadinessAction,
} from "./readingLessonReadiness";

import type { AnswerLimitDiagnostic } from "../reading/answerLimitIntegrity";
import type { ReadingLessonWithStudyData } from "./readingStudyResolver";

export type ReadingLessonPublishLevel =
  | "draft"
  | "exam"
  | "review"
  | "study"
  | "lexicon"
  | "automation";

export type ReadingLessonPublishOption = {
  level: ReadingLessonPublishLevel;
  label: string;
  enabled: boolean;
  description: string;
  blockedBy: string[];
};

export type ReadingLessonAuthoringWorkflow = {
  readiness: ReadingLessonReadiness;
  currentBestPublishLevel: ReadingLessonPublishLevel;
  currentBestPublishLabel: string;
  publishOptions: ReadingLessonPublishOption[];
  primaryNextAction: ReadingLessonReadinessAction | null;
};

function getPublishLevelLabel(level: ReadingLessonPublishLevel) {
  if (level === "draft") return "Draft only";
  if (level === "exam") return "Exam / Practice Ready";
  if (level === "review") return "Review Ready";
  if (level === "study") return "Study Mode Ready";
  if (level === "lexicon") return "Lexicon Ready";

  return "Full Ecosystem Ready";
}

function getCurrentBestPublishLevel(
  options: ReadingLessonPublishOption[],
): ReadingLessonPublishLevel {
  const priority: ReadingLessonPublishLevel[] = [
    "automation",
    "lexicon",
    "study",
    "review",
    "exam",
    "draft",
  ];

  return (
    priority.find((level) =>
      options.some((option) => option.level === level && option.enabled),
    ) ?? "draft"
  );
}

function summarizeAnswerLimitBlockers(
  diagnostics: AnswerLimitDiagnostic[],
): string | null {
  if (diagnostics.length === 0) return null;

  const hasMissingOrInvalidConfig = diagnostics.some(
    (diagnostic) =>
      diagnostic.code === "REQUIRED_LIMIT_MISSING" ||
      diagnostic.code === "INVALID_LIMIT_CONFIG",
  );
  const hasAnswerViolation = diagnostics.some(
    (diagnostic) =>
      diagnostic.code === "ANSWER_EXCEEDS_WORD_ALLOWANCE" ||
      diagnostic.code === "ANSWER_EXCEEDS_NUMBER_ALLOWANCE" ||
      diagnostic.code === "NUMBER_ONLY_CONTAINS_WORD",
  );

  if (hasMissingOrInvalidConfig && hasAnswerViolation) {
    return "Answer limit required or violated.";
  }
  if (hasMissingOrInvalidConfig) {
    return "Answer limit required.";
  }
  return "One or more answers violate the configured answer limit.";
}

function createPublishOptions(
  readiness: ReadingLessonReadiness,
): ReadingLessonPublishOption[] {
  return [
    {
      level: "draft",
      label: "Draft only",
      enabled: true,
      description:
        "Keep this lesson in draft while the teacher continues adding or reviewing data.",
      blockedBy: [],
    },
    {
      level: "exam",
      label: "Exam / Practice Ready",
      enabled: readiness.examReady,
      description:
        "Learners can answer questions and receive scores. This requires passage text, question groups, questions, and answer keys.",
      blockedBy: readiness.examReady
        ? []
        : (() => {
            const reasons: string[] = [];
            if (readiness.missing.questionIdsWithoutAnswer.length > 0) {
              reasons.push(
                `${readiness.missing.questionIdsWithoutAnswer.length} question(s) missing an answer key.`,
              );
            }
            const answerLimitReason = summarizeAnswerLimitBlockers(
              readiness.answerLimitDiagnostics,
            );
            if (answerLimitReason) {
              reasons.push(answerLimitReason);
            }
            if (reasons.length === 0) {
              reasons.push(
                "Missing passage text, question groups, questions, or answer keys.",
              );
            }
            return reasons;
          })(),
    },
    {
      level: "review",
      label: "Review Ready",
      enabled: readiness.reviewReady,
      description:
        "Learners can review answers with evidence and explanations after submission.",
      blockedBy: readiness.reviewReady
        ? []
        : [
            ...(!readiness.examReady ? ["Core lesson is incomplete."] : []),
            ...(
              readiness.missing.questionIdsWithoutEvidence.length > 0
                ? [
                    `${readiness.missing.questionIdsWithoutEvidence.length} question(s) missing evidence.`,
                  ]
                : []
            ),
            ...(
              readiness.missing.questionIdsWithoutExplanation.length > 0
                ? [
                    `${readiness.missing.questionIdsWithoutExplanation.length} question(s) missing explanation.`,
                  ]
                : []
            ),
          ],
    },
    {
      level: "study",
      label: "Study Mode Ready",
      enabled: readiness.examReady && readiness.studyReady,
      description:
        "Learners can use Study Mode and Study Assist with paragraph gist and sentence breakdown support.",
      blockedBy:
        readiness.examReady && readiness.studyReady
          ? []
          : [
              ...(!readiness.examReady ? ["Core lesson is incomplete."] : []),
              ...(
                readiness.missing.passageNumbersWithoutMap.length > 0
                  ? [
                      `Passage map missing for passage(s): ${readiness.missing.passageNumbersWithoutMap.join(
                        ", ",
                      )}.`,
                    ]
                  : []
              ),
              ...(
                readiness.missing.passageNumbersWithoutBreakdown.length > 0
                  ? [
                      `Sentence breakdowns missing for passage(s): ${readiness.missing.passageNumbersWithoutBreakdown.join(
                        ", ",
                      )}.`,
                    ]
                  : []
              ),
            ],
    },
    {
      level: "lexicon",
      label: "Lexicon / Vocab Pack Ready",
      enabled: readiness.examReady && readiness.lexiconReady,
      description:
        "Learners can save vocabulary packs and use lesson-linked vocabulary for future review.",
      blockedBy:
        readiness.examReady && readiness.lexiconReady
          ? []
          : [
              ...(!readiness.examReady ? ["Core lesson is incomplete."] : []),
              ...(
                readiness.missing.passageNumbersWithoutLexicon.length > 0
                  ? [
                      `Lexicon missing for passage(s): ${readiness.missing.passageNumbersWithoutLexicon.join(
                        ", ",
                      )}.`,
                    ]
                  : []
              ),
              ...(
                readiness.missing.lexiconEntryIdsWithoutOccurrence.length > 0
                  ? [
                      `${readiness.missing.lexiconEntryIdsWithoutOccurrence.length} vocab item(s) missing passage occurrence links.`,
                    ]
                  : []
              ),
            ],
    },
    {
      level: "automation",
      label: "Full Ecosystem Ready",
      enabled: readiness.automationReady,
      description:
        "The lesson has enough data for review, study support, vocab packs, mistake analytics, and future recommendation logic.",
      blockedBy: readiness.automationReady
        ? []
        : ["Some review, study, lexicon, or automation metadata is incomplete."],
    },
  ];
}

export function getReadingLessonAuthoringWorkflow(
  lesson: ReadingLessonWithStudyData,
): ReadingLessonAuthoringWorkflow {
  const readiness = auditReadingLessonReadiness(lesson);
  const publishOptions = createPublishOptions(readiness);
  const currentBestPublishLevel = getCurrentBestPublishLevel(publishOptions);

  return {
    readiness,
    publishOptions,
    currentBestPublishLevel,
    currentBestPublishLabel: getPublishLevelLabel(currentBestPublishLevel),
    primaryNextAction: readiness.nextActions[0] ?? null,
  };
}