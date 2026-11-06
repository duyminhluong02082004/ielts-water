import { getApiBaseUrl } from "./apiConfig";

/**
 * Browser client for /api/v1/tutor — the signed-in learner's chat with the
 * IELTS AI Tutor. Reading the conversation never calls the AI.
 */

export type TutorSkill = "READING" | "LISTENING" | "WRITING" | "SPEAKING";

export type TutorMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestions: string[];
  createdAt: string;
};

export type TutorConversation = { id: string; title: string | null; messages: TutorMessage[] };

export type TutorStatus = { aiAvailable: boolean; conversation: TutorConversation | null };

export type TutorFailure =
  | { kind: "not_authenticated" }
  | { kind: "ai_unavailable" }
  | { kind: "busy" }
  | { kind: "daily_limit" }
  | { kind: "failed" }
  | { kind: "network" };

export type TutorResult<T> = { ok: true; data: T } | { ok: false; failure: TutorFailure };

async function request<T>(path: string, init?: RequestInit): Promise<TutorResult<T>> {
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
  if (code === "AI_NOT_CONFIGURED") return { ok: false, failure: { kind: "ai_unavailable" } };
  if (code === "AI_DAILY_LIMIT" || response.status === 429) return { ok: false, failure: { kind: "daily_limit" } };
  if (code === "AI_BUSY" || response.status === 503) return { ok: false, failure: { kind: "busy" } };
  return { ok: false, failure: { kind: "failed" } };
}

export function getCurrentTutorConversation(): Promise<TutorResult<TutorStatus>> {
  return request("/tutor/conversations/current");
}

export function startTutorConversation(): Promise<TutorResult<TutorConversation>> {
  return request("/tutor/conversations", { method: "POST" });
}

export function sendTutorMessage(conversationId: string, content: string, skill: TutorSkill | null, context: TutorPageContext | null = null): Promise<TutorResult<TutorMessage>> {
  return request(`/tutor/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, skill, context }),
  });
}

/** AI-06: what the tutor can see on this page, or null. Never calls the AI. */
export type TutorPageContext = { skill: TutorSkill; lessonSlug?: string; attemptRef?: string };
export type TutorContextPreview = { label: string; skill: TutorSkill; withAttempt: boolean };

export function getTutorContext(context: TutorPageContext): Promise<TutorResult<{ context: TutorContextPreview | null }>> {
  const query = new URLSearchParams({ skill: context.skill, ...(context.lessonSlug ? { lessonSlug: context.lessonSlug } : {}), ...(context.attemptRef ? { attemptRef: context.attemptRef } : {}) });
  return request(`/tutor/context?${query.toString()}`);
}
