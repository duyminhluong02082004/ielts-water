import type { startAttempt } from "../api/attemptsClient";

type StartAttemptInput = Parameters<typeof startAttempt>[0];

/**
 * ADM-02 — the "start" requests Listening and Writing send when the learner submits (both keep the draft
 * on the device until then). They MUST carry the time the learner really began: the API accepts a lesson
 * hidden after that moment for 24 h, and refuses one without it. Kept here so a test can pin it.
 */
export function listeningStartRequest(input: { mode: "FULL_TEST" | "SECTION_PRACTICE" | string; contentRef: string; startedAtMs: number }): StartAttemptInput {
  return {
    skill: "LISTENING",
    mode: input.mode === "FULL_TEST" ? "EXAM" : "PRACTICE",
    lessonId: input.contentRef,
    startedAt: new Date(input.startedAtMs).toISOString(),
  };
}

export function writingStartRequest(input: { promptId: string; draftMode: "TIMED" | "UNTIMED"; draftStartedAt: string }): StartAttemptInput {
  return {
    skill: "WRITING",
    mode: "PRACTICE",
    lessonId: input.promptId,
    scopeConfig: { mode: input.draftMode },
    startedAt: input.draftStartedAt,
  };
}
