import type { AttemptResponse, AttemptResponseType } from "../../types/learning.types";
import type { NormalizedListeningQuestion } from "../listening-study/listeningContentAdapter";
import { areListeningAnswersEquivalent } from "./answerScoring";

/**
 * Checks a learner's answer against the canonical `correctAnswer` and any
 * `acceptedAnswers` alternates (e.g. "20th" vs "20" vs "twentieth") — the
 * one thing the original 2-question-type version of this file didn't do,
 * since the demo lessons never populated acceptedAnswers.
 */
export function isListeningAnswerCorrect(
  userAnswer: string | undefined,
  question: { correctAnswer: string; acceptedAnswers: string[] },
): boolean {
  if (!userAnswer || !userAnswer.trim()) return false;

  return [question.correctAnswer, ...question.acceptedAnswers].some((candidate) =>
    areListeningAnswersEquivalent(userAnswer, candidate),
  );
}

export function getListeningAttemptResponseType(kind: NormalizedListeningQuestion["kind"]): AttemptResponseType {
  return kind === "options" ? "SELECT" : "TEXT";
}

export function buildListeningAttemptResponses(params: {
  questions: NormalizedListeningQuestion[];
  answers: Record<number, string>;
  attemptId: string;
}): AttemptResponse[] {
  return params.questions.map((question) => {
    const userAnswer = params.answers[question.questionNumber] ?? "";
    const isCorrect = isListeningAnswerCorrect(userAnswer, question);

    return {
      id: `response-${params.attemptId}-${question.questionNumber}`,
      attemptId: params.attemptId,
      // The authored question number, not the DB row's UUID — a reference
      // unique only within this test, matching how Reading's own questionId
      // already works (types/learning.types.ts's AttemptResponse doc).
      questionId: question.questionNumber,
      questionNumber: question.questionNumber,
      questionType: question.questionType,
      responseType: getListeningAttemptResponseType(question.kind),
      userAnswer,
      correctAnswerSnapshot: question.correctAnswer,
      isCorrect,
    };
  });
}

export function calculateListeningScore(responses: AttemptResponse[]): number {
  return responses.filter((response) => response.isCorrect).length;
}
