import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../types/reading.types";
import {
  ANSWER_RECALL_QUESTION_TYPES,
  diagnoseLessonAnswerLimits,
} from "../../lib/reading/answerLimitIntegrity";

// Re-exported (not redefined) — lib/reading/answerLimitIntegrity.ts is now
// the canonical home, since the Study Mode Teacher Readiness pipeline needs
// the same membership and neither validation system should own the other's
// dependency. components/reading-exam/ReadingExamPage.tsx already imports
// this from this module for its own Sentence Help leak-anchoring; that
// import keeps working unchanged.
export { ANSWER_RECALL_QUESTION_TYPES };

type ReadingLessonLike = {
  title: string;
  paragraphs: {
    id: string;
    text: string;
  }[];
  questions: ReadingQuestion[];
  questionGroups: ReadingQuestionGroup[];
  // Deliberately an index signature, not a literal `{ passageMaps?: ... }`
  // shape — lessons whose `study` only has e.g. `{ lexicon: [...] }` (no
  // passageMaps at all) share zero property names with a literal optional
  // shape, which TypeScript's weak-type check rejects even though it's a
  // valid, harmless case here. Read defensively at the call site instead.
  study?: Record<string, unknown>;
};

type PassageMapLike = {
  paragraphId: string;
  practiceGistEn?: string;
};

function getPassageMaps(lesson: ReadingLessonLike): PassageMapLike[] {
  const passageMaps = lesson.study?.passageMaps;

  return Array.isArray(passageMaps) ? (passageMaps as PassageMapLike[]) : [];
}

type SentenceBreakdownLike = {
  id: string;
  paragraphId: string;
  original: string;
  practiceHelpEn?: string;
};

function getSentenceBreakdowns(
  lesson: ReadingLessonLike,
): SentenceBreakdownLike[] {
  const sentenceBreakdowns = lesson.study?.sentenceBreakdowns;

  return Array.isArray(sentenceBreakdowns)
    ? (sentenceBreakdowns as SentenceBreakdownLike[])
    : [];
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Whole-word/whole-phrase occurrence check on normalized text, so "small"
// is caught as its own word without false-flagging "smaller".
function containsAnswerToken(text: string, answer: string) {
  const normalizedText = normalizeForOverlapCheck(text);
  const normalizedAnswer = normalizeForOverlapCheck(answer);

  if (!normalizedText || !normalizedAnswer) return false;

  const pattern = new RegExp(`\\b${escapeRegExp(normalizedAnswer)}\\b`, "i");

  return pattern.test(normalizedText);
}

export type ReadingLessonValidationResult = {
  errors: string[];
  warnings: string[];
};

function getPassageText(lesson: ReadingLessonLike) {
  return lesson.paragraphs.map((paragraph) => paragraph.text).join(" ");
}

function normalizeText(text: string) {
  return text.replace(/\s+/g, " ").trim().toLowerCase();
}

function hasDuplicateNumbers(numbers: number[]) {
  return new Set(numbers).size !== numbers.length;
}

// Lowercase, strip punctuation, collapse whitespace — deliberately crude so
// the overlap check below catches obvious copy-paste / near-restatement
// leaks. This is lexical only: it cannot detect a paraphrase that leaks the
// same meaning in different words, so it is not a substitute for manually
// reading each Practice Gist against its lesson's Matching Headings options.
export function normalizeForOverlapCheck(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hasLexicalOverlap(gistText: string, optionText: string) {
  const normalizedGist = normalizeForOverlapCheck(gistText);
  const normalizedOption = normalizeForOverlapCheck(optionText);

  if (!normalizedGist || !normalizedOption) return false;

  if (normalizedGist === normalizedOption) return true;

  return (
    normalizedGist.includes(normalizedOption) ||
    normalizedOption.includes(normalizedGist)
  );
}

export function validateReadingLesson(
  lesson: ReadingLessonLike,
): ReadingLessonValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const passageText = normalizeText(getPassageText(lesson));

  // Batch 8: exact-id lookup set for the internal-locator-leak check below
  // — semantic equality against this lesson's own paragraph ids, not a
  // generic ID-shaped regex, so real authored prose (which can never be
  // byte-for-byte identical to a paragraph id) is never falsely flagged.
  const paragraphIdSet = new Set(lesson.paragraphs.map((paragraph) => paragraph.id));

  const questionIds = lesson.questions.map((question) => question.id);
  const questionNumbers = lesson.questions.map(
    (question) => question.questionNumber,
  );

  const questionIdSet = new Set(questionIds);

  if (!lesson.title.trim()) {
    errors.push("Lesson title is missing.");
  }

  if (lesson.paragraphs.length === 0) {
    errors.push("Lesson has no paragraphs.");
  }

  if (lesson.questions.length === 0) {
    errors.push("Lesson has no questions.");
  }

  if (lesson.questionGroups.length === 0) {
    errors.push("Lesson has no question groups.");
  }

  if (hasDuplicateNumbers(questionIds)) {
    errors.push("There are duplicate question IDs.");
  }

  if (hasDuplicateNumbers(questionNumbers)) {
    errors.push("There are duplicate question numbers.");
  }

  lesson.questions.forEach((question) => {
    if (!question.questionText.trim()) {
      errors.push(`Question ${question.questionNumber} is missing questionText.`);
    }

    if (!question.correctAnswer.trim()) {
      errors.push(`Question ${question.questionNumber} is missing correctAnswer.`);
    }

const evidenceForSearch = question.evidenceText ?? question.evidence;

if (!evidenceForSearch.trim()) {
  warnings.push(`Question ${question.questionNumber} is missing evidenceText.`);
}

if (
  evidenceForSearch.trim() &&
  !passageText.includes(normalizeText(evidenceForSearch))
) {
  warnings.push(
    `Evidence text for question ${question.questionNumber} was not found exactly in the passage.`,
  );
}

// Batch 8: catches an internal paragraph locator (e.g. "expertise-p3")
// leaking into learner-facing Evidence because evidenceText/displayEvidence
// were never authored for this question. Resolves the exact same
// three-way contract the Review renderer now uses (see
// QuestionGroupRenderer.tsx's evidenceForDisplay): displayEvidence ->
// evidenceText -> evidence. Flags only an EXACT match against one of this
// lesson's own paragraph ids — semantic equality, not a presence check and
// not a generic ID-shaped regex — so real prose is never falsely flagged
// and Kakapo's legacy convention (real prose stored directly in
// `evidence`, never equal to a paragraph id) is never rejected either.
// Supersedes the old "is missing displayEvidence" warning, which checked
// only whether a fallback-resolved value was non-empty — since `evidence`
// is a required field, that value could never actually be empty, making
// the old warning permanently unreachable regardless of content quality.
// Removed rather than kept alongside this one.
const learnerFacingEvidence = (
  question.displayEvidence ?? question.evidenceText ?? question.evidence
).trim();

if (learnerFacingEvidence && paragraphIdSet.has(learnerFacingEvidence)) {
  warnings.push(
    `Question ${question.questionNumber}'s learner-facing Evidence ("${learnerFacingEvidence}") is an internal paragraph locator, not readable prose — add evidenceText or displayEvidence.`,
  );
}

    if (
      (question.rendererType === "SELECT" ||
        question.rendererType === "RADIO_GROUP") &&
      (!question.options || question.options.length === 0)
    ) {
      errors.push(
        `Question ${question.questionNumber} uses ${question.rendererType} but has no options.`,
      );
    }
  });

  // Practice Gist / Matching Headings lexical-overlap check (warning only —
  // see normalizeForOverlapCheck's comment above for why this can't prove
  // semantic safety, only catch obvious copy-paste-level leaks).
  const passageMapByParagraphId = new Map(
    getPassageMaps(lesson).map((item) => [item.paragraphId, item]),
  );

  lesson.questions.forEach((question) => {
    if (question.questionType !== "MATCHING_HEADINGS") return;

    const practiceGistEn = passageMapByParagraphId.get(
      question.evidence,
    )?.practiceGistEn;

    if (!practiceGistEn) return;

    const overlappingOption = (question.options ?? []).find((option) =>
      hasLexicalOverlap(practiceGistEn, option),
    );

    if (overlappingOption) {
      warnings.push(
        `Paragraph "${question.evidence}"'s practiceGistEn closely overlaps with Matching Headings option "${overlappingOption}" (question ${question.questionNumber}). This is a lexical-only check — review manually before trusting it.`,
      );
    }
  });

  // Sentence Help / answer-recall lexical-overlap check (warning only —
  // same lexical-only caveat as above: this catches obvious verbatim or
  // near-verbatim leaks, it cannot detect a paraphrase that leaks the same
  // meaning in different words, so manual review of practiceHelpEn against
  // each mapped question's correctAnswer remains mandatory regardless of
  // what this reports).
  //
  // Risk-anchoring (which risky question, if any, maps to which sentence
  // breakdown) uses evidenceText only to find the mapping — evidenceText
  // itself is never treated as answer-candidate text. Only each mapped
  // question's correctAnswer is checked against the authored
  // practiceHelpEn.
  const sentenceBreakdowns = getSentenceBreakdowns(lesson);

  sentenceBreakdowns.forEach((breakdown) => {
    if (!breakdown.practiceHelpEn) return;

    const mappedRiskyQuestions = lesson.questions.filter((question) => {
      if (!ANSWER_RECALL_QUESTION_TYPES.has(question.questionType)) {
        return false;
      }

      const evidenceForMapping = question.evidenceText ?? question.evidence;

      return (
        evidenceForMapping.trim().length > 0 &&
        normalizeForOverlapCheck(breakdown.original).includes(
          normalizeForOverlapCheck(evidenceForMapping),
        )
      );
    });

    mappedRiskyQuestions.forEach((question) => {
      const leaks =
        hasLexicalOverlap(breakdown.practiceHelpEn as string, question.correctAnswer) ||
        containsAnswerToken(breakdown.practiceHelpEn as string, question.correctAnswer);

      if (leaks) {
        warnings.push(
          `Sentence breakdown "${breakdown.id}"'s practiceHelpEn closely overlaps with the correctAnswer "${question.correctAnswer}" of answer-recall question ${question.questionNumber}. This is a lexical-only check — review manually before trusting it.`,
        );
      }
    });
  });

  lesson.questionGroups.forEach((group) => {
    if (!group.id.trim()) {
      errors.push("A question group is missing id.");
    }

    if (!group.title.trim()) {
      errors.push(`Group ${group.id} is missing title.`);
    }

    if (!group.instruction.trim()) {
      errors.push(`Group ${group.id} is missing instruction.`);
    }

    if (group.questionIds.length === 0) {
      errors.push(`Group ${group.id} has no questionIds.`);
    }

    group.questionIds.forEach((questionId) => {
      if (!questionIdSet.has(questionId)) {
        errors.push(
          `Group ${group.id} references question ${questionId}, but that question does not exist in questions.`,
        );
      }
    });

    if (
      group.questionType === "MATCHING_HEADINGS" &&
      (!group.options || group.options.length === 0)
    ) {
      errors.push(`Group ${group.id} is MATCHING_HEADINGS but has no options.`);
    }

    if (
      group.questionType === "MULTIPLE_SELECTION" &&
      (!group.options || group.options.length === 0)
    ) {
      errors.push(`Group ${group.id} is MULTIPLE_SELECTION but has no options.`);
    }

    if (
      group.questionType === "MATCHING_INFORMATION" &&
      (!group.options || group.options.length === 0)
    ) {
      errors.push(
        `Group ${group.id} is MATCHING_INFORMATION but has no paragraph options.`,
      );
    }

    if (group.questionType === "SUMMARY_COMPLETION" && !group.summary) {
      errors.push(`Group ${group.id} is SUMMARY_COMPLETION but has no summary.`);
    }

    if (group.questionType === "TABLE_COMPLETION" && !group.table) {
      errors.push(`Group ${group.id} is TABLE_COMPLETION but has no table.`);
    }
  });

  // Answer-limit integrity — required-type membership, word/number
  // counting, configuration sanity, and the answer-vs-limit comparison all
  // live in lib/reading/answerLimitIntegrity.ts (the same engine the Study
  // Mode Teacher Readiness pipeline consumes), not here, so the two systems
  // can never compute conflicting answers to "is this group's answerLimit
  // valid." Every diagnostic today is blocker-level, so each maps directly
  // onto this validator's `errors`, not `warnings`.
  diagnoseLessonAnswerLimits(lesson).forEach((diagnostic) => {
    errors.push(diagnostic.message);
  });

  return {
    errors,
    warnings,
  };
}