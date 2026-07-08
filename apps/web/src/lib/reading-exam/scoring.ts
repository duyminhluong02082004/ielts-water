import type { AttemptResponse, AttemptResponseType } from "../../types/learning.types";
import type { ReadingQuestion } from "../../types/reading.types";

export type ReadingReviewSummary = {
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  byType: Record<
    string,
    {
      total: number;
      correct: number;
      wrong: number;
      unanswered: number;
    }
  >;
};

export function normalizeAnswer(value: string) {
  return value.trim().toLowerCase();
}

export function isReadingAnswerCorrect(
  userAnswer: string | undefined,
  correctAnswer: string,
) {
  if (!userAnswer) return false;

  return normalizeAnswer(userAnswer) === normalizeAnswer(correctAnswer);
}

export function isFullReadingBandEligible(total: number) {
  return total >= 36 && total <= 42;
}

export function getReadingAccuracyPercent(correct: number, total: number) {
  if (total === 0) return 0;

  return Math.round((correct / total) * 100);
}

export function getReadingBandEstimate(
  correct: number,
  total: number,
): number | undefined {
  if (!isFullReadingBandEligible(total)) return undefined;

  const rawBand = (correct / total) * 9;

  return Math.round(rawBand * 2) / 2;
}

export function getReadingAttemptResponseType(
  rendererType: string,
): AttemptResponseType {
  if (rendererType === "TEXT_INPUT") return "TEXT";
  if (rendererType === "CHECKBOX_GROUP") return "CHECKBOX";

  return "SELECT";
}

export function buildReadingAttemptResponses(params: {
  questions: ReadingQuestion[];
  answers: Record<number, string>;
  attemptId: string;
  submittedAt: string;
}): AttemptResponse[] {
  return params.questions.map((question) => {
    const userAnswer = params.answers[question.id] ?? "";
    const isCorrect = isReadingAnswerCorrect(
      userAnswer,
      question.correctAnswer,
    );

    return {
      id: `response-${params.attemptId}-${question.id}`,
      attemptId: params.attemptId,
      questionId: question.id,
      questionNumber: question.questionNumber,
      questionType: question.questionType,
      responseType: getReadingAttemptResponseType(question.rendererType),
      userAnswer,
      correctAnswerSnapshot: question.correctAnswer,
      isCorrect: Boolean(userAnswer.trim()) && isCorrect,
      answeredAt: params.submittedAt,
    };
  });
}

export function calculateReadingScore(responses: AttemptResponse[]) {
  return responses.filter((response) => response.isCorrect).length;
}

export function getReadingReviewSummary(
  questions: ReadingQuestion[],
  answers: Record<number, string>,
): ReadingReviewSummary {
  const total = questions.length;

  const correct = questions.filter((question) =>
    isReadingAnswerCorrect(answers[question.id], question.correctAnswer),
  ).length;

  const unanswered = questions.filter((question) => {
    const answer = answers[question.id];

    return !answer || !answer.trim();
  }).length;

  const wrong = total - correct - unanswered;

  const byType = questions.reduce<ReadingReviewSummary["byType"]>(
    (result, question) => {
      const key = question.questionType;

      if (!result[key]) {
        result[key] = {
          total: 0,
          correct: 0,
          wrong: 0,
          unanswered: 0,
        };
      }

      const answer = answers[question.id];
      const isUnanswered = !answer || !answer.trim();
      const isCorrect = isReadingAnswerCorrect(answer, question.correctAnswer);

      result[key].total += 1;

      if (isUnanswered) {
        result[key].unanswered += 1;
      } else if (isCorrect) {
        result[key].correct += 1;
      } else {
        result[key].wrong += 1;
      }

      return result;
    },
    {},
  );

  return {
    total,
    correct,
    wrong,
    unanswered,
    byType,
  };
}