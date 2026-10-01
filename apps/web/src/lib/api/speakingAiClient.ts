import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/speaking/sessions/:attemptId/ai-assessment — the
 * AI assessment of the learner's own Speaking session, built from the
 * transcripts of their recordings. Reading it never runs the AI.
 */

export type SpeakingCriterion = { band: number; strengths: string[]; weaknesses: string[]; improvements: string[] };

export type SpeakingAnswerFeedback = {
  questionKey: string;
  relevance: "ON_TOPIC" | "PARTLY" | "OFF_TOPIC";
  comment: string;
  corrections: { original: string; correction: string; explanation: string }[];
  betterVersion: string;
  facts: { wordCount: number; wordsPerMinute: number | null; longPauses: number; flaggedWords: string[] };
};

export type SpeakingAiResult = {
  criteria: { fluencyCoherence: SpeakingCriterion; lexicalResource: SpeakingCriterion; grammaticalRange: SpeakingCriterion };
  pronunciationBand: null;
  pronunciationAdvice: string[];
  answers: SpeakingAnswerFeedback[];
  priorityImprovements: string[];
  summary: string;
};

export type SpeakingAiAssessment = {
  aiAvailable: boolean;
  readiness: "ready" | "waiting" | "no_speech";
  status: "not_requested" | "pending" | "processing" | "completed" | "failed";
  result: SpeakingAiResult | null;
};

export type SpeakingAiFailure = "not_authenticated" | "ai_unavailable" | "daily_limit" | "waiting" | "no_speech" | "network" | "unexpected";

export type SpeakingAiCall<T> = { ok: true; data: T } | { ok: false; failure: SpeakingAiFailure };

async function request<T>(path: string, init?: RequestInit): Promise<SpeakingAiCall<T>> {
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
  if (code === "AI_NOT_CONFIGURED" || response.status === 503) return { ok: false, failure: "ai_unavailable" };
  if (code === "AI_DAILY_LIMIT" || response.status === 429) return { ok: false, failure: "daily_limit" };
  if (code === "TRANSCRIPTS_PENDING") return { ok: false, failure: "waiting" };
  if (code === "NOT_ENOUGH_SPEECH") return { ok: false, failure: "no_speech" };
  return { ok: false, failure: "unexpected" };
}

export function getSpeakingAiAssessment(attemptId: string): Promise<SpeakingAiCall<SpeakingAiAssessment>> {
  return request(`/speaking/sessions/${encodeURIComponent(attemptId)}/ai-assessment`);
}

export function requestSpeakingAiAssessment(attemptId: string): Promise<SpeakingAiCall<SpeakingAiAssessment>> {
  return request(`/speaking/sessions/${encodeURIComponent(attemptId)}/ai-assessment`, { method: "POST" });
}
