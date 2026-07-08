import type { ReadingQuestion } from "../../types/reading.types";

export function normalizeAnswer(value: string) {
  return value.trim().toLowerCase();
}

export function isAnswerCorrect(userAnswer: string | undefined, correctAnswer: string) {
  if (!userAnswer) return false;

  return normalizeAnswer(userAnswer) === normalizeAnswer(correctAnswer);
}

export function getReviewSummary(
  questions: ReadingQuestion[],
  answers: Record<number, string>,
) {
  const total = questions.length;

  const correct = questions.filter((question) =>
    isAnswerCorrect(answers[question.id], question.correctAnswer),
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
    const isCorrect = isAnswerCorrect(answer, question.correctAnswer);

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