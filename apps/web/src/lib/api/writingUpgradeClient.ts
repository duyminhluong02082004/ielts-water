import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/writing/attempts/:attemptId/sentences (WRT-10):
 * the signed-in learner's own essay, sentence by sentence, and AI rewrites of
 * one sentence at two higher bands. Listing never runs the AI; asking starts
 * the rewrite in the background, and listing again shows when it is ready.
 */

export type SentenceChangeKind = "vocabulary" | "grammar" | "cohesion" | "precision" | "correction";

export type SentenceUpgrade = {
  original: string;
  versions: {
    targetBand: number;
    sentence: string;
    changes: { kind: SentenceChangeKind; from: string; to: string; why: string }[];
  }[];
  tip: string;
};

export type SentenceUpgradeState = {
  /** "processing": the rewrite is being made in the background — ask again shortly. */
  status: "none" | "processing" | "completed" | "failed";
  upgrade: SentenceUpgrade | null;
};

export type EssaySentences = {
  aiAvailable: boolean;
  targetBands: [number, number];
  remainingToday: number;
  sentences: ({ index: number; paragraph: number; text: string; upgradable: boolean } & SentenceUpgradeState)[];
};

export type UpgradeFailure = "daily_limit" | "busy" | "unavailable" | "network" | "unexpected";

export type UpgradeResult<T> = { ok: true; data: T } | { ok: false; failure: UpgradeFailure };

async function request<T>(path: string, init?: RequestInit): Promise<UpgradeResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, { ...init, credentials: "include" });
  } catch {
    return { ok: false, failure: "network" };
  }
  if (response.ok) return { ok: true, data: (await response.json()) as T };
  const code = ((await response.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code;
  if (code === "AI_DAILY_LIMIT" || response.status === 429) return { ok: false, failure: "daily_limit" };
  if (code === "AI_BUSY") return { ok: false, failure: "busy" };
  if (code === "AI_NOT_CONFIGURED") return { ok: false, failure: "unavailable" };
  return { ok: false, failure: "unexpected" };
}

export function getEssaySentences(attemptId: string): Promise<UpgradeResult<EssaySentences>> {
  return request(`/writing/attempts/${encodeURIComponent(attemptId)}/sentences`);
}

export function upgradeSentence(attemptId: string, index: number): Promise<UpgradeResult<SentenceUpgradeState>> {
  return request(`/writing/attempts/${encodeURIComponent(attemptId)}/sentences/${index}/upgrade`, { method: "POST" });
}
