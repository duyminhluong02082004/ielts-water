import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/attempts (BE-02/BE-03/BE-04) — skill-agnostic
 * on the server, so this file is not Reading- or Listening-specific either.
 * Listening is the first caller to actually wire a frontend to it; Reading's
 * own attempt pages still read/write localStorage only (see
 * services/reading-exam/attemptService.ts's stubs).
 *
 * Same cookie-session pattern as authClient.ts: no token handling here, and
 * every call sets `credentials: "include"`.
 */

export type AttemptSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export type AttemptMode = "EXAM" | "PRACTICE" | "REVIEW" | "STUDY";
export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "ABANDONED";
export type AttemptAnswerType =
  | "SELECT"
  | "TEXT"
  | "CHECKBOX"
  | "ESSAY"
  | "AUDIO"
  | "SPEAKING_TRANSCRIPT";

export type AttemptAnswerResource = {
  id: string;
  responseType: AttemptAnswerType;
  questionId: number | null;
  questionNumber: number | null;
  userAnswer: string;
  correctAnswerSnapshot: string | null;
  isCorrect: boolean | null;
  score: number | null;
  maxScore: number | null;
  answeredAt: string | null;
};

export type AttemptResource = {
  id: string;
  skill: AttemptSkill;
  mode: AttemptMode;
  status: AttemptStatus;
  contentRef: { lessonId: string; contentVersion: string | null };
  clientRef: string | null;
  draftVersion: number;
  scopeConfig: unknown;
  draftState: unknown;
  startedAt: string;
  submittedAt: string | null;
  timeSpentSeconds: number | null;
  score: number | null;
  maxScore: number | null;
  bandEstimate: number | null;
  responses: AttemptAnswerResource[];
};

export type AttemptFailure =
  | { kind: "not_authenticated" }
  | { kind: "not_found" }
  | { kind: "network" }
  | { kind: "unexpected"; status: number };

export type AttemptResult =
  | { ok: true; attempt: AttemptResource }
  | { ok: false; failure: AttemptFailure };

async function send(method: string, path: string, body?: unknown): Promise<Response | null> {
  try {
    return await fetch(`${getApiBaseUrl()}/api/v1${path}`, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      credentials: "include",
    });
  } catch {
    // A genuine network failure and a CORS rejection are indistinguishable
    // from fetch(), exactly as authClient.ts's `send` already found.
    return null;
  }
}

function toFailure(response: Response): AttemptFailure {
  if (response.status === 401) return { kind: "not_authenticated" };
  if (response.status === 404) return { kind: "not_found" };
  return { kind: "unexpected", status: response.status };
}

/**
 * Creates a draft attempt. No `clientRef` is sent from Listening on purpose:
 * a clientRef makes `start` idempotent by making it permanently unique per
 * learner (BE-04), which is right for a Reading draft a learner resumes, but
 * wrong for "Làm lại" here — a second Listening attempt of the same lesson
 * must be a new attempt, not the first one handed back again.
 */
export async function startAttempt(input: {
  skill: AttemptSkill;
  mode: AttemptMode;
  lessonId: string;
  // Skill-owned, opaque (schema.prisma's Attempt.scopeConfig comment) —
  // Writing uses this for its TIMED/UNTIMED sitting mode, which needs to
  // survive submit (unlike draftState, scopeConfig isn't cleared then).
  scopeConfig?: Record<string, unknown>;
  // When the learner actually began, if earlier than this request — the
  // server defaults to "now" otherwise.
  startedAt?: string;
  // Makes the start idempotent (BE-04): Reading sends its browser attempt id
  // so syncing the same attempt twice never creates a second one.
  clientRef?: string;
}): Promise<AttemptResult> {
  const response = await send("POST", "/attempts", {
    skill: input.skill,
    mode: input.mode,
    contentRef: { lessonId: input.lessonId },
    ...(input.scopeConfig ? { scopeConfig: input.scopeConfig } : {}),
    ...(input.startedAt ? { startedAt: input.startedAt } : {}),
    ...(input.clientRef ? { clientRef: input.clientRef } : {}),
  });
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, attempt: (await response.json()) as AttemptResource };
  return { ok: false, failure: toFailure(response) };
}

export type AttemptListResult =
  | { ok: true; items: AttemptResource[]; nextCursor: string | null }
  | { ok: false; failure: AttemptFailure };

/**
 * The caller's own attempts, newest-first-by-id (server's own ordering) —
 * used by the global cross-prompt Writing History page, unlike
 * WritingSubmissionsPage's local, per-prompt-only history.
 */
export async function listAttempts(input: {
  skill?: AttemptSkill;
  status?: AttemptStatus;
  cursor?: string;
  limit?: number;
}): Promise<AttemptListResult> {
  const params = new URLSearchParams();
  if (input.skill) params.set("skill", input.skill);
  if (input.status) params.set("status", input.status);
  if (input.cursor) params.set("cursor", input.cursor);
  if (input.limit) params.set("limit", String(input.limit));

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/attempts?${params.toString()}`, {
      credentials: "include",
    });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }

  if (!response.ok) return { ok: false, failure: toFailure(response) };

  const page = (await response.json()) as { items: AttemptResource[]; nextCursor: string | null };
  return { ok: true, items: page.items, nextCursor: page.nextCursor };
}

export async function getAttempt(id: string): Promise<AttemptResult> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}/api/v1/attempts/${encodeURIComponent(id)}`, {
      credentials: "include",
    });
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }

  if (response.ok) return { ok: true, attempt: (await response.json()) as AttemptResource };
  return { ok: false, failure: toFailure(response) };
}

/**
 * Autosave (PATCH /attempts/:id): an in-progress attempt's draftState, time
 * spent, or abandoning it. Speaking's mock test is the first caller — its
 * position in the test has to survive a refresh, which localStorage alone
 * cannot promise once the recordings themselves live on the server.
 */
export async function updateAttempt(
  id: string,
  input: {
    draftState?: Record<string, unknown> | null;
    timeSpentSeconds?: number;
    status?: "ABANDONED";
  },
): Promise<AttemptResult> {
  const response = await send("PATCH", `/attempts/${encodeURIComponent(id)}`, input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, attempt: (await response.json()) as AttemptResource };
  return { ok: false, failure: toFailure(response) };
}

export type SubmitAttemptAnswerInput = {
  responseType: AttemptAnswerType;
  questionId?: number;
  questionNumber?: number;
  userAnswer: string;
  correctAnswerSnapshot?: string;
  isCorrect?: boolean;
  score?: number;
  maxScore?: number;
};

export async function submitAttempt(
  id: string,
  input: {
    submittedAt: string;
    timeSpentSeconds?: number;
    score?: number;
    maxScore?: number;
    responses: SubmitAttemptAnswerInput[];
  },
): Promise<AttemptResult> {
  const response = await send("POST", `/attempts/${encodeURIComponent(id)}/submit`, input);
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, attempt: (await response.json()) as AttemptResource };
  return { ok: false, failure: toFailure(response) };
}
