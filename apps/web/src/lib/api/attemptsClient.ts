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
}): Promise<AttemptResult> {
  const response = await send("POST", "/attempts", {
    skill: input.skill,
    mode: input.mode,
    contentRef: { lessonId: input.lessonId },
  });
  if (!response) return { ok: false, failure: { kind: "network" } };
  if (response.ok) return { ok: true, attempt: (await response.json()) as AttemptResource };
  return { ok: false, failure: toFailure(response) };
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
