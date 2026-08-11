import type {
  ReadingQuestion,
  ReadingQuestionGroup,
} from "../../types/reading.types";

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

// Question types whose correctAnswer is a literal word/phrase lifted
// straight from the passage ("answer recall"), as opposed to a judgment
// (TFNG) or a letter/option choice (MCQ, Matching types) — only this
// family can have its answer verbatim-leaked by a faithful sentence
// translation, which is what the Sentence Help safety check below guards
// against.
export const ANSWER_RECALL_QUESTION_TYPES = new Set([
  "SENTENCE_COMPLETION",
  "NOTE_COMPLETION",
  "SUMMARY_COMPLETION",
  "TABLE_COMPLETION",
  "FLOW_CHART_COMPLETION",
  "DIAGRAM_LABELING",
  "SHORT_ANSWER",
]);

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
const evidenceForDisplay = question.displayEvidence ?? question.evidence;

if (!evidenceForSearch.trim()) {
  warnings.push(`Question ${question.questionNumber} is missing evidenceText.`);
}

if (!evidenceForDisplay.trim()) {
  warnings.push(
    `Question ${question.questionNumber} is missing displayEvidence.`,
  );
}

if (
  evidenceForSearch.trim() &&
  !passageText.includes(normalizeText(evidenceForSearch))
) {
  warnings.push(
    `Evidence text for question ${question.questionNumber} was not found exactly in the passage.`,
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

    // Automatic validation for the structured word-limit metadata (see
    // ReadingAnswerLimit's doc comment): every correctAnswer this group's
    // questions actually store must fit the word count the group's own
    // answerLimit declares, so an author changing an answer can't silently
    // drift out of sync with the instruction shown to learners.
    if (group.answerLimit) {
      const { maxWords } = group.answerLimit;

      group.questionIds.forEach((questionId) => {
        const question = lesson.questions.find((q) => q.id === questionId);

        if (!question || !question.correctAnswer.trim()) return;

        const wordCount = question.correctAnswer.trim().split(/\s+/).length;

        if (wordCount > maxWords) {
          errors.push(
            `Group ${group.id}'s answerLimit allows at most ${maxWords} word(s), but question ${question.questionNumber}'s correctAnswer "${question.correctAnswer}" has ${wordCount}.`,
          );
        }
      });
    }
  });

  return {
    errors,
    warnings,
  };
}