import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/listening/attempts/:attemptId/explanations —
 * AI explanations of the signed-in learner's own wrong Listening answers.
 * Listing never triggers the AI; only requestListeningExplanation does.
 */

export type ListeningErrorType =
  | "MISHEARD_INFORMATION"
  | "PARAPHRASE_MISUNDERSTANDING"
  | "DISTRACTOR_CONFUSION"
  | "KEYWORD_MISUNDERSTANDING"
  | "DETAIL_MISREAD"
  | "VOCABULARY_MISUNDERSTANDING"
  | "SPELLING_ERROR"
  | "NUMBER_OR_NAME_ERROR"
  | "QUESTION_REQUIREMENT_MISUNDERSTANDING"
  | "UNKNOWN";

export type EvidenceQuote = {
  segmentOrder: number;
  speaker: string | null;
  quote: string;
  startTime: number;
  endTime: number;
};

export type ListeningExplanationResult = {
  questionType: string;
  whyCorrect: string;
  whyLearnerWrong: string | null;
  evidence: EvidenceQuote[];
  distractor: (EvidenceQuote & { note: string }) | null;
  errorType: ListeningErrorType;
  errorReason: string | null;
  howToAvoid: string;
  vocabulary: { term: string; meaningVi: string; note: string }[];
};

export type ListeningExplanationStatus =
  | "not_requested"
  | "pending"
  | "processing"
  | "completed"
  | "insufficient_evidence"
  | "failed";

export type ListeningExplanation = {
  questionNumber: number;
  status: ListeningExplanationStatus;
  result: ListeningExplanationResult | null;
};

export type ListeningExplanations = { aiAvailable: boolean; items: ListeningExplanation[] };

export type ExplanationFailure =
  | { kind: "not_authenticated" }
  | { kind: "not_found" }
  | { kind: "ai_unavailable" }
  | { kind: "daily_limit" }
  | { kind: "not_explainable" }
  | { kind: "network" }
  | { kind: "unexpected"; status: number };

export type ExplanationResult<T> = { ok: true; data: T } | { ok: false; failure: ExplanationFailure };

async function request<T>(path: string, init?: RequestInit): Promise<ExplanationResult<T>> {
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
  if (response.status === 409 || response.status === 400) return { ok: false, failure: { kind: "not_explainable" } };
  return { ok: false, failure: { kind: "unexpected", status: response.status } };
}

export function listListeningExplanations(attemptId: string): Promise<ExplanationResult<ListeningExplanations>> {
  return request(`/listening/attempts/${encodeURIComponent(attemptId)}/explanations`);
}

export function requestListeningExplanation(attemptId: string, questionNumber: number): Promise<ExplanationResult<ListeningExplanation>> {
  return request(`/listening/attempts/${encodeURIComponent(attemptId)}/explanations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ questionNumber }),
  });
}
