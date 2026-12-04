import { startAttempt, submitAttempt } from "../api/attemptsClient";
import type { LearningAttempt } from "../../types/learning.types";

/**
 * RD-01 — copies a submitted Reading attempt from the browser to the
 * learner's account, so Progress, the study streak and AI explanations can
 * see it. The browser copy stays the one the Reading pages render; this only
 * adds a server copy.
 *
 * Idempotent: the browser attempt id is sent as `clientRef`, so a second sync
 * returns the same server attempt, and submitting an already-submitted
 * attempt returns it unchanged. Signed out, it simply fails (401) and nothing
 * changes. Returns whether the server now has the attempt.
 */
export async function syncReadingAttempt(attempt: LearningAttempt): Promise<boolean> {
  return (await syncReadingAttemptOutcome(attempt)) === "saved";
}

/** Why a sync did not happen matters: a guest (signed out) is normal, anything else the learner must be told. */
export type SyncOutcome = "saved" | "signed-out" | "failed";

export async function syncReadingAttemptOutcome(attempt: LearningAttempt): Promise<SyncOutcome> {
  if (attempt.skill !== "READING" || !attempt.submittedAt) return "failed";

  const started = await startAttempt({
    skill: "READING",
    mode: attempt.mode === "EXAM" ? "EXAM" : "PRACTICE",
    lessonId: attempt.lessonId,
    // The learner's ORIGINAL start (not a timer-adjusted one): the API accepts a lesson hidden after that moment for 24 h.
    startedAt: attempt.startedAt,
    clientRef: attempt.id,
  });
  if (!started.ok) return started.failure.kind === "not_authenticated" ? "signed-out" : "failed";
  if (started.attempt.status === "SUBMITTED") return "saved";

  const submitted = await submitAttempt(started.attempt.id, {
    submittedAt: attempt.submittedAt,
    timeSpentSeconds: attempt.timeSpentSeconds,
    score: attempt.score,
    maxScore: attempt.maxScore,
    responses: attempt.responses.map((response) => ({
      responseType: response.responseType,
      questionId: response.questionId,
      questionNumber: response.questionNumber,
      userAnswer: response.userAnswer,
      correctAnswerSnapshot: response.correctAnswerSnapshot,
      isCorrect: response.isCorrect,
    })),
  });
  if (submitted.ok) return "saved";
  return submitted.failure.kind === "not_authenticated" ? "signed-out" : "failed";
}
