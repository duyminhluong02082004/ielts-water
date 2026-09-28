import type { AttemptResponse, AttemptResponseType } from "../../types/learning.types";
import type { ListeningQuestion } from "../../types/listening.types";
import { areListeningAnswersEquivalent } from "./answerScoring";

export function isListeningAnswerCorrect(userAnswer: string | undefined, correctAnswer: string) {
  return areListeningAnswersEquivalent(userAnswer, correctAnswer);
}

export function getListeningAttemptResponseType(
  rendererType: string,
): AttemptResponseType {
  if (rendererType === "TEXT_INPUT") return "TEXT";

  return "SELECT";
}

export function buildListeningAttemptResponses(params: {
  questions: ListeningQuestion[];
  answers: Record<number, string>;
  attemptId: string;
}): AttemptResponse[] {
  return params.questions.map((question) => {
    const userAnswer = params.answers[question.id] ?? "";
    const isCorrect = Boolean(userAnswer.trim()) && isListeningAnswerCorrect(userAnswer, question.correctAnswer);

    return {
      id: `response-${params.attemptId}-${question.id}`,
      attemptId: params.attemptId,
      questionId: question.id,
      questionNumber: question.questionNumber,
      questionType: question.questionType,
      responseType: getListeningAttemptResponseType(question.rendererType),
      userAnswer,
      correctAnswerSnapshot: question.correctAnswer,
      isCorrect,
    };
  });
}

export function calculateListeningScore(responses: AttemptResponse[]): number {
  return responses.filter((response) => response.isCorrect).length;
}
