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
};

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