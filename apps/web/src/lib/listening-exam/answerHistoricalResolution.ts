// Same invariant as lib/reading/answerHistoricalResolution.ts, for
// Listening: a SUBMITTED attempt is immutable evidence of what happened at
// submission. Editing a lesson's correctAnswer later must never silently
// flip a historical Correct/Wrong result — see that file's module doc for
// the full priority rules this mirrors.

import { areListeningAnswersEquivalent } from "./answerScoring";

export type ListeningHistoricalAnswerResult = {
  isCorrect: boolean;
  correctAnswerDisplay: string;
};

function isUsableAnswerString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function resolveListeningHistoricalAnswerResult(params: {
  userAnswer: string | undefined;
  storedIsCorrect: unknown;
  correctAnswerSnapshot: unknown;
  liveCorrectAnswer: string;
}): ListeningHistoricalAnswerResult {
  const { userAnswer, storedIsCorrect, correctAnswerSnapshot, liveCorrectAnswer } = params;

  const hasUsableSnapshot = isUsableAnswerString(correctAnswerSnapshot);
  const correctAnswerDisplay = hasUsableSnapshot ? correctAnswerSnapshot : liveCorrectAnswer;

  if (typeof storedIsCorrect === "boolean") {
    return { isCorrect: storedIsCorrect, correctAnswerDisplay };
  }

  if (hasUsableSnapshot) {
    return {
      isCorrect: areListeningAnswersEquivalent(userAnswer, correctAnswerSnapshot),
      correctAnswerDisplay,
    };
  }

  return {
    isCorrect: areListeningAnswersEquivalent(userAnswer, liveCorrectAnswer),
    correctAnswerDisplay,
  };
}

export function buildListeningHistoricalAnswerResultsByQuestionId(params: {
  responses: {
    questionId?: number | null;
    userAnswer?: string;
    isCorrect?: unknown;
    correctAnswerSnapshot?: unknown;
  }[];
  liveCorrectAnswerById: Record<number, string>;
}): Record<number, ListeningHistoricalAnswerResult> {
  const results: Record<number, ListeningHistoricalAnswerResult> = {};

  for (const response of params.responses) {
    if (typeof response.questionId !== "number") continue;

    const liveCorrectAnswer = params.liveCorrectAnswerById[response.questionId];
    if (liveCorrectAnswer === undefined) continue;

    results[response.questionId] = resolveListeningHistoricalAnswerResult({
      userAnswer: response.userAnswer,
      storedIsCorrect: response.isCorrect,
      correctAnswerSnapshot: response.correctAnswerSnapshot,
      liveCorrectAnswer,
    });
  }

  return results;
}
