import type { LearningAttempt } from "../../types/learning.types";
import type { ReadingAttemptDraft } from "../../storage/reading-exam/attemptDraftStorage";

export async function createReadingAttemptOnServer(
  _lessonId: string,
): Promise<LearningAttempt | null> {
  // Future backend integration:
  // POST /api/reading/attempts
  return null;
}

export async function autosaveReadingAttemptToServer(
  _draft: ReadingAttemptDraft,
): Promise<{ ok: boolean }> {
  // Future backend integration:
  // PATCH /api/reading/attempts/:attemptId/autosave
  return {
    ok: false,
  };
}

export async function submitReadingAttemptToServer(
  _attempt: LearningAttempt,
): Promise<{ ok: boolean; attempt?: LearningAttempt }> {
  // Future backend integration:
  // POST /api/reading/attempts/:attemptId/submit
  return {
    ok: false,
  };
}

export async function loadReadingAttemptFromServer(
  _attemptId: string,
): Promise<LearningAttempt | null> {
  // Future backend integration:
  // GET /api/reading/attempts/:attemptId
  return null;
}