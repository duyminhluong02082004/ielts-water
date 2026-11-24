import { getApiBaseUrl } from "./apiConfig";
import { collectAllPages, LIST_PAGE_SIZE } from "./collectAllPages";
import type { ListeningTest, ListeningTestSummary } from "../../types/listening.types";

/**
 * Browser client for /api/v1/listening — content only (public, not a
 * learner's own data). Same fetch/result-type pattern as attemptsClient.ts/
 * authClient.ts. Attempts/progress against Listening content go through the
 * existing attemptsClient.ts (skill: "LISTENING") — nothing here duplicates
 * that.
 */

export type ListeningContentFailure =
  | { kind: "not_found" }
  | { kind: "network" }
  | { kind: "unexpected"; status: number };

export type ListeningProgressAttempt = {
  attemptId: string;
  lessonId: string;
  submittedAt: string | null;
  score: number | null;
  maxScore: number | null;
  bandEstimate: number | null;
};

export type ListeningProgress = {
  testsCompleted: number;
  averageScore: number | null;
  averageMaxScore: number | null;
  averageBand: number | null;
  recentAttempts: ListeningProgressAttempt[];
};

async function getJson<T>(path: string): Promise<{ ok: true; data: T } | { ok: false; failure: ListeningContentFailure }> {
  let response: Response;

  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { credentials: "include" });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }

  if (response.status === 404) return { ok: false, failure: { kind: "not_found" } };
  if (!response.ok) return { ok: false, failure: { kind: "unexpected", status: response.status } };

  return { ok: true, data: (await response.json()) as T };
}

export async function listListeningTests(
  query: { topic?: string; difficulty?: string; questionType?: string } = {},
): Promise<{ ok: true; items: ListeningTestSummary[] } | { ok: false; failure: ListeningContentFailure }> {
  const params = new URLSearchParams();
  if (query.topic) params.set("topic", query.topic);
  if (query.difficulty) params.set("difficulty", query.difficulty);
  if (query.questionType) params.set("questionType", query.questionType);

  params.set("limit", String(LIST_PAGE_SIZE));
  // The API pages by cursor; follow it so the whole catalogue shows, not just page one.
  const result = await collectAllPages((cursor) => {
    const pageParams = new URLSearchParams(params);
    if (cursor) pageParams.set("cursor", cursor);
    return getJson<{ items: ListeningTestSummary[]; nextCursor: string | null }>(`/listening/tests?${pageParams.toString()}`);
  });

  if (!result.ok) return result;
  return { ok: true, items: result.data.items };
}

export async function getListeningTest(
  slug: string,
): Promise<{ ok: true; test: ListeningTest } | { ok: false; failure: ListeningContentFailure }> {
  const result = await getJson<ListeningTest>(`/listening/tests/${encodeURIComponent(slug)}`);
  if (!result.ok) return result;
  return { ok: true, test: result.data };
}

export async function getListeningProgress(): Promise<
  { ok: true; progress: ListeningProgress } | { ok: false; failure: ListeningContentFailure }
> {
  const result = await getJson<ListeningProgress>("/listening/progress");
  if (!result.ok) return result;
  return { ok: true, progress: result.data };
}
