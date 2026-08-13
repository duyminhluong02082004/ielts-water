import type { LearningAttempt } from "../../types/learning.types";
import { listReadingAttemptDrafts } from "../../storage/reading-exam/attemptDraftStorage";

export type ReadingListingLearnerState = "unseen" | "inProgress" | "completed";

export type ReadingScoreSnapshot = {
  score: number;
  maxScore: number;
};

export type LearnerLessonState = {
  learnerState: ReadingListingLearnerState;
  attemptCount: number;
  latestAttemptAt: string | null;
  latestScore: ReadingScoreSnapshot | null;
  bestScore: ReadingScoreSnapshot | null;
};

function getAttemptsStorageKey(lessonId: string) {
  return `ielts-water-reading-attempts-${lessonId}`;
}

function readSubmittedAttempts(lessonId: string): LearningAttempt[] {
  if (typeof window === "undefined") return [];

  const raw = window.localStorage.getItem(getAttemptsStorageKey(lessonId));

  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as LearningAttempt[];

    return parsed.filter((attempt) => attempt.status === "SUBMITTED");
  } catch {
    return [];
  }
}

function hasInProgressDraft(lessonId: string): boolean {
  // listReadingAttemptDrafts() already scans every draft key and keeps
  // only ones with real progress (hasDraftProgress) — reused as-is so
  // this can never disagree with what the Continue shelf itself shows.
  return listReadingAttemptDrafts().some((draft) => draft.lessonId === lessonId);
}

function toScoreSnapshot(attempt: LearningAttempt): ReadingScoreSnapshot | null {
  if (typeof attempt.score !== "number" || typeof attempt.maxScore !== "number") {
    return null;
  }

  if (attempt.maxScore <= 0) return null;

  return { score: attempt.score, maxScore: attempt.maxScore };
}

function getLatestAttempt(attempts: LearningAttempt[]): LearningAttempt | null {
  return attempts.reduce<LearningAttempt | null>((latest, attempt) => {
    if (!attempt.submittedAt) return latest;
    if (!latest?.submittedAt) return attempt;

    return new Date(attempt.submittedAt).getTime() >
      new Date(latest.submittedAt).getTime()
      ? attempt
      : latest;
  }, null);
}

function getBestAttempt(attempts: LearningAttempt[]): LearningAttempt | null {
  return attempts.reduce<LearningAttempt | null>((best, attempt) => {
    const attemptScore = toScoreSnapshot(attempt);

    if (!attemptScore) return best;

    const bestScore = best ? toScoreSnapshot(best) : null;

    if (!bestScore) return attempt;

    const attemptRatio = attemptScore.score / attemptScore.maxScore;
    const bestRatio = bestScore.score / bestScore.maxScore;

    return attemptRatio > bestRatio ? attempt : best;
  }, null);
}

// Read-side aggregation over EXISTING draft + submitted-attempt storage —
// no new persistence schema. Precedence, per Task 07: an in-progress
// draft always wins, even over previously completed attempts, so a
// learner who finished a lesson and later started a new attempt sees it
// as "In progress" again rather than staying stuck on "Completed".
export function getLearnerLessonState(lessonId: string): LearnerLessonState {
  const attempts = readSubmittedAttempts(lessonId);
  const inProgress = hasInProgressDraft(lessonId);

  const learnerState: ReadingListingLearnerState = inProgress
    ? "inProgress"
    : attempts.length > 0
      ? "completed"
      : "unseen";

  const latestAttempt = getLatestAttempt(attempts);
  const bestAttempt = getBestAttempt(attempts);

  return {
    learnerState,
    attemptCount: attempts.length,
    latestAttemptAt: latestAttempt?.submittedAt ?? null,
    latestScore: latestAttempt ? toScoreSnapshot(latestAttempt) : null,
    bestScore: bestAttempt ? toScoreSnapshot(bestAttempt) : null,
  };
}
