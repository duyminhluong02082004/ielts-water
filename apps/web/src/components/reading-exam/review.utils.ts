import type { ReadingQuestion } from "../../types/reading.types";
import { areReadingAnswersEquivalent } from "../../lib/reading/answerScoring";
import type { ReadingHistoricalAnswerResult } from "../../lib/reading/answerHistoricalResolution";

export function isAnswerCorrect(userAnswer: string | undefined, correctAnswer: string) {
  return areReadingAnswersEquivalent(userAnswer, correctAnswer);
}

// Historical Attempt Review only — when a question has an entry in
// historicalResults, its stored result wins over a fresh live comparison
// (see lib/reading/answerHistoricalResolution.ts). Undefined/no-entry in
// every live context, where behavior is unchanged from Batch 2.
function resolveIsCorrect(
  question: ReadingQuestion,
  answer: string | undefined,
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>,
) {
  const historical = historicalResults?.[question.id];

  if (historical) return historical.isCorrect;

  return isAnswerCorrect(answer, question.correctAnswer);
}

export function getReviewSummary(
  questions: ReadingQuestion[],
  answers: Record<number, string>,
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>,
) {
  const total = questions.length;

  const correct = questions.filter((question) =>
    resolveIsCorrect(question, answers[question.id], historicalResults),
  ).length;

  const unanswered = questions.filter((question) => {
    const answer = answers[question.id];
    return !answer || !answer.trim();
  }).length;

  const wrong = total - correct - unanswered;

  const byType = questions.reduce<
    Record<
      string,
      {
        total: number;
        correct: number;
        wrong: number;
        unanswered: number;
      }
    >
  >((result, question) => {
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
    const isCorrect = resolveIsCorrect(question, answer, historicalResults);

    result[key].total += 1;

    if (isUnanswered) {
      result[key].unanswered += 1;
    } else if (isCorrect) {
      result[key].correct += 1;
    } else {
      result[key].wrong += 1;
    }

    return result;
  }, {});

  return {
    total,
    correct,
    wrong,
    unanswered,
    byType,
  };
}