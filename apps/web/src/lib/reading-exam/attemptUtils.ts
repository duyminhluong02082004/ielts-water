import type {
  AttemptAnnotation,
  AttemptResponse,
  LearningAttempt,
} from "../../types/learning.types";
import type { ReadingScopeConfig } from "../../types/reading.types";

export function createReadingAttemptId(lessonId: string) {
  return `${lessonId}-${Date.now()}`;
}

export function createEmptyReadingAttempt(params: {
  lessonId: string;
  userId?: string;
  mode?: LearningAttempt["mode"];
  scopeConfig?: ReadingScopeConfig;
}): LearningAttempt {
  const attemptId = createReadingAttemptId(params.lessonId);

  return {
    id: attemptId,
    userId: params.userId ?? "local-user",
    examType: "IELTS",
    skill: "READING",
    lessonId: params.lessonId,
    scopeConfig: params.scopeConfig,
    mode: params.mode ?? "EXAM",
    status: "IN_PROGRESS",
    startedAt: new Date().toISOString(),
    responses: [],
    annotations: [],
  };
}

export function updateAttemptResponses(
  attempt: LearningAttempt,
  responses: AttemptResponse[],
): LearningAttempt {
  return {
    ...attempt,
    responses,
  };
}

export function updateAttemptAnnotations(
  attempt: LearningAttempt,
  annotations: AttemptAnnotation[],
): LearningAttempt {
  return {
    ...attempt,
    annotations,
  };
}

export function submitReadingAttempt(params: {
  attempt: LearningAttempt;
  responses: AttemptResponse[];
  annotations: AttemptAnnotation[];
  score: number;
  maxScore: number;
  timeSpentSeconds?: number;
  scopeConfig?: ReadingScopeConfig;
}): LearningAttempt {
  return {
    ...params.attempt,
    scopeConfig: params.scopeConfig ?? params.attempt.scopeConfig,
    status: "SUBMITTED",
    submittedAt: new Date().toISOString(),
    responses: params.responses,
    annotations: params.annotations,
    score: params.score,
    maxScore: params.maxScore,
    timeSpentSeconds: params.timeSpentSeconds,
  };
}