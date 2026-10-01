import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/writing/attempts/:attemptId/assessment — the AI
 * assessment of the signed-in learner's own essay. Reading it never runs the
 * AI; only requestWritingAssessment does.
 */

export type WritingCriterionResult = {
  band: number;
  strengths: string[];
  weaknesses: string[];
  improvements: string[];
};

export type WritingCorrection = {
  criterion: "task" | "coherence" | "lexical" | "grammar";
  type: "grammar" | "vocabulary" | "spelling" | "punctuation" | "cohesion" | "task";
  original: string;
  correction: string;
  issue: string;
  explanation: string;
};

export type WritingAssessmentResult = {
  taskType: "TASK_1" | "TASK_2";
  category: string;
  wordCount: number;
  minimumWords: number;
  estimatedTaskBand: number;
  criteria: {
    taskAchievement?: WritingCriterionResult;
    taskResponse?: WritingCriterionResult;
    coherenceCohesion: WritingCriterionResult;
    lexicalResource: WritingCriterionResult;
    grammaticalRangeAccuracy: WritingCriterionResult;
  };
  languageCorrections: WritingCorrection[];
  priorityImprovements: string[];
  summary: string;
};

export type WritingAssessmentStatus = "not_requested" | "pending" | "processing" | "completed" | "failed";

export type WritingAssessment = {
  aiAvailable: boolean;
  assessable: boolean;
  wordCount: number;
  minimumWords: number;
  status: WritingAssessmentStatus;
  result: WritingAssessmentResult | null;
};

export type AssessmentFailure =
  | { kind: "not_authenticated" }
  | { kind: "not_found" }
  | { kind: "ai_unavailable" }
  | { kind: "daily_limit" }
  | { kind: "too_short" }
  | { kind: "network" }
  | { kind: "unexpected"; status: number };

export type AssessmentResult<T> = { ok: true; data: T } | { ok: false; failure: AssessmentFailure };

async function request<T>(path: string, init?: RequestInit): Promise<AssessmentResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { ...init, credentials: "include" });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
  if (response.ok) return { ok: true, data: (await response.json()) as T };

  let code: string | undefined;
  try {
    code = ((await response.json()) as { error?: { code?: string } }).error?.code;
  } catch {
    code = undefined;
  }
  if (response.status === 401) return { ok: false, failure: { kind: "not_authenticated" } };
  if (response.status === 404) return { ok: false, failure: { kind: "not_found" } };
  if (code === "AI_NOT_CONFIGURED" || response.status === 503) return { ok: false, failure: { kind: "ai_unavailable" } };
  if (code === "AI_DAILY_LIMIT" || response.status === 429) return { ok: false, failure: { kind: "daily_limit" } };
  if (code === "ESSAY_TOO_SHORT") return { ok: false, failure: { kind: "too_short" } };
  return { ok: false, failure: { kind: "unexpected", status: response.status } };
}

export function getWritingAssessment(attemptId: string): Promise<AssessmentResult<WritingAssessment>> {
  return request(`/writing/attempts/${encodeURIComponent(attemptId)}/assessment`);
}

export function requestWritingAssessment(attemptId: string): Promise<AssessmentResult<WritingAssessment>> {
  return request(`/writing/attempts/${encodeURIComponent(attemptId)}/assessment`, { method: "POST" });
}
