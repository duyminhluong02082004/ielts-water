import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for the learner's goal and the entry (placement) test
 * (PLAN-01): /api/v1/learner/* and /api/v1/placement/*. The server decides the
 * score — the test it hands out carries no answer keys.
 */

export type Goal = { targetBand: number; examDate: string | null; weeklyHours: number; updatedAt: string };
export type GoalInput = { targetBand: number; examDate: string | null; weeklyHours: number };

export type PlacementReadingQuestion = {
  questionNumber: number;
  questionType: string;
  questionText: string;
  instruction: string;
  options: string[];
  answerHint: string | null;
};

export type PlacementListeningQuestion = {
  questionNumber: number;
  questionType: string;
  kind: "options" | "blank";
  prompt: string;
  options: { key: string; label: string }[];
};

export type PlacementTest = {
  reading: { title: string; timeLimitMinutes: number; paragraphs: { label: string; text: string }[]; questions: PlacementReadingQuestion[] };
  listening: {
    title: string;
    sectionNumber: number;
    audioUrl: string | null;
    script: { speaker?: string; text: string }[];
    questions: PlacementListeningQuestion[];
  };
  estimatedMinutes: number;
};

export type PlacementSection = {
  lessonSlug: string;
  correct: number;
  total: number;
  band: number;
  questions: { questionNumber: number; questionType: string; correct: boolean }[];
};

export type PlacementTypeRow = { skill: "READING" | "LISTENING"; questionType: string; correct: number; total: number };

export type PlacementResult = {
  id: string;
  takenAt: string;
  durationSeconds: number | null;
  reading: PlacementSection;
  listening: PlacementSection;
  overallBand: number;
  byType: PlacementTypeRow[];
};

/** PLAN-03: may the learner sit the entry test again now; if not, from when (ISO instant). Always available to staff. */
export type PlacementRetake = { availableNow: boolean; nextAvailableAt: string | null; /** Days between sittings, from the API; absent in older responses. */ cooldownDays?: number };

export type LearnerSummary = {
  goal: Goal | null;
  latestPlacement: PlacementResult | null;
  gapToGoal: number | null;
  placementRequired: boolean;
  placementRetake: PlacementRetake;
};

export type PlacementSubmission = {
  readingAnswers: Record<string, string>;
  listeningAnswers: Record<string, string>;
  durationSeconds?: number;
};

export type PlacementFailure =
  | { kind: "not_authenticated" }
  | { kind: "network" }
  | { kind: "unexpected"; status: number; code?: string; nextAvailableAt?: string; cooldownDays?: number };
export type PlacementApiResult<T> = { ok: true; data: T } | { ok: false; failure: PlacementFailure };

async function call<T>(path: string, init?: { method: string; body: unknown }): Promise<PlacementApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      method: init?.method,
      credentials: "include",
      headers: init ? { "Content-Type": "application/json" } : undefined,
      body: init ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
  if (response.status === 401) return { ok: false, failure: { kind: "not_authenticated" } };
  if (!response.ok) {
    // Errors arrive as { error: { code, message } } (PLAT-02 §4.2).
    const body = (await response.json().catch(() => null)) as { error?: { code?: string; details?: { nextAvailableAt?: unknown; cooldownDays?: unknown } } } | null;
    const next = body?.error?.details?.nextAvailableAt;
    const days = body?.error?.details?.cooldownDays;
    return { ok: false, failure: { kind: "unexpected", status: response.status, code: body?.error?.code, ...(typeof next === "string" ? { nextAvailableAt: next } : {}), ...(typeof days === "number" ? { cooldownDays: days } : {}) } };
  }
  return { ok: true, data: (await response.json()) as T };
}

export function getLearnerSummary(): Promise<PlacementApiResult<LearnerSummary>> {
  return call<LearnerSummary>("/learner/summary");
}

export function saveGoal(input: GoalInput): Promise<PlacementApiResult<Goal>> {
  return call<Goal>("/learner/goal", { method: "PUT", body: input });
}

export function getPlacementTest(): Promise<PlacementApiResult<PlacementTest>> {
  return call<PlacementTest>("/placement/test");
}

export function submitPlacement(input: PlacementSubmission): Promise<PlacementApiResult<PlacementResult>> {
  return call<PlacementResult>("/placement/submit", { method: "POST", body: input });
}

/** The learner's own results, newest first (PLAN-03 compares the latest two). */
export function listPlacementResults(limit = 2): Promise<PlacementApiResult<{ items: PlacementResult[]; nextCursor: string | null }>> {
  return call<{ items: PlacementResult[]; nextCursor: string | null }>(`/placement/results?limit=${limit}`);
}
