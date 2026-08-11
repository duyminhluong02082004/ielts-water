// ---------------------------------------------------------------------------
// Historical Attempt Review consistency — resolves, per question, what a
// PERSISTED attempt should show today for correctness and the answer key,
// without letting either drift from what was true at submission time.
//
// Core principle: a submitted attempt is immutable evidence of what
// happened at submission. Editing a lesson's correctAnswer later, or
// evolving the scoring-equivalence policy (see answerScoring.ts) later,
// must never silently flip a historical Correct/Wrong result. Only a
// future, explicit regrade system may revise historical results — that
// system does not exist yet, and this module does not attempt to build it.
//
// Priority for correctness (per response):
//   A. response.isCorrect, if it's an actual boolean — the real submit-time
//      adjudication — wins outright, regardless of what current scoring
//      policy or the live lesson data would now say.
//   B. legacy fallback: isCorrect missing/unusable, but
//      correctAnswerSnapshot is a usable string — recompute equivalence
//      against that frozen snapshot (still not the live lesson key).
//   C. last-resort legacy fallback: neither isCorrect nor
//      correctAnswerSnapshot is usable (attempt predates both fields) —
//      only then fall back to the live lesson's current correctAnswer.
//
// Priority for the displayed answer key (independent of the above):
//   A. correctAnswerSnapshot, if usable — the key as it existed at submit
//      time.
//   B. the live lesson's correctAnswer, only when no snapshot was stored.
//
// Runtime-safe on purpose: localStorage may hold attempts written by older
// app versions before these fields existed, so every stored value is
// checked at runtime rather than trusted from its static AttemptResponse
// type. Nothing here mutates the stored attempt.
// ---------------------------------------------------------------------------

import { areReadingAnswersEquivalent } from "./answerScoring";

export type ReadingHistoricalAnswerResult = {
  isCorrect: boolean;
  correctAnswerDisplay: string;
};

function isUsableAnswerString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function resolveHistoricalAnswerResult(params: {
  userAnswer: string | undefined;
  storedIsCorrect: unknown;
  correctAnswerSnapshot: unknown;
  liveCorrectAnswer: string;
}): ReadingHistoricalAnswerResult {
  const { userAnswer, storedIsCorrect, correctAnswerSnapshot, liveCorrectAnswer } =
    params;

  const hasUsableSnapshot = isUsableAnswerString(correctAnswerSnapshot);
  const correctAnswerDisplay = hasUsableSnapshot
    ? correctAnswerSnapshot
    : liveCorrectAnswer;

  if (typeof storedIsCorrect === "boolean") {
    return { isCorrect: storedIsCorrect, correctAnswerDisplay };
  }

  if (hasUsableSnapshot) {
    return {
      isCorrect: areReadingAnswersEquivalent(userAnswer, correctAnswerSnapshot),
      correctAnswerDisplay,
    };
  }

  return {
    isCorrect: areReadingAnswersEquivalent(userAnswer, liveCorrectAnswer),
    correctAnswerDisplay,
  };
}

// Assembles the per-question map historical Attempt Review UI consumes.
// `responses` accepts loosely-typed persisted records on purpose (see
// module doc above) rather than assuming today's AttemptResponse shape.
// A response whose questionId no longer maps to a liveCorrectAnswerById
// entry (e.g. the question was removed from the lesson) is skipped —
// there is no live key to fall back to and nothing sensible to show.
export function buildHistoricalAnswerResultsByQuestionId(params: {
  responses: {
    questionId?: number;
    userAnswer?: string;
    isCorrect?: unknown;
    correctAnswerSnapshot?: unknown;
  }[];
  liveCorrectAnswerById: Record<number, string>;
}): Record<number, ReadingHistoricalAnswerResult> {
  const results: Record<number, ReadingHistoricalAnswerResult> = {};

  for (const response of params.responses) {
    if (typeof response.questionId !== "number") continue;

    const liveCorrectAnswer = params.liveCorrectAnswerById[response.questionId];

    if (liveCorrectAnswer === undefined) continue;

    results[response.questionId] = resolveHistoricalAnswerResult({
      userAnswer: response.userAnswer,
      storedIsCorrect: response.isCorrect,
      correctAnswerSnapshot: response.correctAnswerSnapshot,
      liveCorrectAnswer,
    });
  }

  return results;
}
