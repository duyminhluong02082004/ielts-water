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
function normalizeForOverlapCheck(text: string) {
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

  return {
    errors,
    warnings,
  };
}