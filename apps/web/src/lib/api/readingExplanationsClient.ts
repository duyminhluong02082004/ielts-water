import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/reading/attempts/:clientRef/explanations — AI
 * explanations of the signed-in learner's own wrong Reading answers. The
 * clientRef is the browser attempt id (the attempt is synced on submit).
 */

export type ReadingErrorType =
  | "NOT_GIVEN_CONFUSION"
  | "KEYWORD_MATCHING"
  | "PARAPHRASE_MISUNDERSTANDING"
  | "DETAIL_MISREAD"
  | "INFERENCE_ERROR"
  | "VOCABULARY_MISUNDERSTANDING"
  | "QUESTION_REQUIREMENT_MISUNDERSTANDING"
  | "UNKNOWN";

export type ReadingExplanationResult = {
  questionType: string;
  whyCorrect: string;
  whyLearnerWrong: string | null;
  evidence: { paragraphId: string; paragraphLabel: string; quote: string }[];
  errorType: ReadingErrorType;
  errorReason: string | null;
  optionAnalysis: { option: string; whyNot: string }[];
  howToAvoid: string;
  vocabulary: { term: string; meaningInContext: string; paraphraseOf: string; whyItMatters: string }[];
};

export type ReadingExplanation = {
  questionId: number;
  status: "not_requested" | "pending" | "processing" | "completed" | "insufficient_evidence" | "failed";
  result: ReadingExplanationResult | null;
};

export type ReadingExplanations = { aiAvailable: boolean; items: ReadingExplanation[] };

export type ReadingExplanationFailure = "not_authenticated" | "not_found" | "ai_unavailable" | "daily_limit" | "not_explainable" | "network" | "unexpected";

export type ReadingExplanationCall<T> = { ok: true; data: T } | { ok: false; failure: ReadingExplanationFailure };

async function request<T>(path: string, init?: RequestInit): Promise<ReadingExplanationCall<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { ...init, credentials: "include" });
  } catch {
    return { ok: false, failure: "network" };
  }
  if (response.ok) return { ok: true, data: (await response.json()) as T };
  let code: string | undefined;
  try {
    code = ((await response.json()) as { error?: { code?: string } }).error?.code;
  } catch {
    code = undefined;
  }
  if (response.status === 401) return { ok: false, failure: "not_authenticated" };
  if (response.status === 404) return { ok: false, failure: "not_found" };
  if (code === "AI_NOT_CONFIGURED" || response.status === 503) return { ok: false, failure: "ai_unavailable" };
  if (code === "AI_DAILY_LIMIT" || response.status === 429) return { ok: false, failure: "daily_limit" };
  if (response.status === 409 || response.status === 400) return { ok: false, failure: "not_explainable" };
  return { ok: false, failure: "unexpected" };
}

const path = (clientRef: string) => `/reading/attempts/${encodeURIComponent(clientRef)}/explanations`;

export function listReadingExplanations(clientRef: string): Promise<ReadingExplanationCall<ReadingExplanations>> {
  return request(path(clientRef));
}

export function requestReadingExplanation(clientRef: string, questionId: number): Promise<ReadingExplanationCall<ReadingExplanation>> {
  return request(path(clientRef), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questionId }) });
}
