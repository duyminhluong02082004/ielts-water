import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/reading/lessons/:slug/paraphrase-maps (RD-23):
 * how each question of a lesson rephrases its passage. Content shared by
 * every learner — reading it is public and never runs the AI; asking for a
 * missing map needs an account and runs in the background.
 */

export type ParaphraseRelation = "same_meaning" | "synonym" | "opposite" | "broader_narrower" | "not_stated";

export type ParaphraseMap = {
  paragraphId: string;
  paragraphLabel: string;
  pairs: { question: string; passage: string; relation: ParaphraseRelation; note: string }[];
  takeaway: string;
};

export type ParaphraseMapState = { questionId: number; status: "none" | "processing" | "completed" | "failed"; map: ParaphraseMap | null };

export type ParaphraseMapFailure = "not_authenticated" | "daily_limit" | "unavailable" | "network" | "unexpected";

type Result<T> = { ok: true; data: T } | { ok: false; failure: ParaphraseMapFailure };

async function request<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { ...init, credentials: "include" });
  } catch {
    return { ok: false, failure: "network" };
  }
  if (response.ok) return { ok: true, data: (await response.json()) as T };
  const code = ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code;
  if (response.status === 401) return { ok: false, failure: "not_authenticated" };
  if (code === "AI_DAILY_LIMIT" || response.status === 429) return { ok: false, failure: "daily_limit" };
  if (code === "AI_NOT_CONFIGURED") return { ok: false, failure: "unavailable" };
  return { ok: false, failure: "unexpected" };
}

export function listParaphraseMaps(slug: string): Promise<Result<{ aiAvailable: boolean; items: ParaphraseMapState[] }>> {
  return request(`/reading/lessons/${encodeURIComponent(slug)}/paraphrase-maps`);
}

export function requestParaphraseMap(slug: string, questionId: number): Promise<Result<ParaphraseMapState>> {
  return request(`/reading/lessons/${encodeURIComponent(slug)}/questions/${questionId}/paraphrase-map`, { method: "POST" });
}
