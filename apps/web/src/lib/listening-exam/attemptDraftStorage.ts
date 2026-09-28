"use client";

// A learner leaving mid-attempt (back button, closed tab, accidental
// navigation) must not lose everything they've answered so far. This is
// Listening's own small version of Reading's attemptDraftStorage: local to
// this browser only, not synced through the Attempts API — the API's
// draftState PATCH exists for a signed-in learner, but a guest can take a
// Listening lesson too, and the save has to work the same way for both.
//
// Deliberately narrow: only `answers` and `startedAt` (so the elapsed timer
// stays accurate across a resume) are kept. No annotations, no assist
// usage — Listening has neither.

export type ListeningAttemptDraft = {
  answers: Record<number, string>;
  startedAt: number;
  savedAt: number;
};

function draftStorageKey(testId: string): string {
  return `ielts-water-listening-draft-${testId}`;
}

export function loadListeningAttemptDraft(testId: string): ListeningAttemptDraft | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(draftStorageKey(testId));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<ListeningAttemptDraft> | null;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.answers !== "object" ||
      parsed.answers === null ||
      typeof parsed.startedAt !== "number"
    ) {
      return null;
    }

    return {
      answers: parsed.answers as Record<number, string>,
      startedAt: parsed.startedAt,
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : parsed.startedAt,
    };
  } catch {
    // Malformed JSON from an older app version, or storage blocked
    // (private browsing) — either way, there is no usable draft.
    return null;
  }
}

export function saveListeningAttemptDraft(
  testId: string,
  draft: { answers: Record<number, string>; startedAt: number },
): void {
  if (typeof window === "undefined") return;

  try {
    const payload: ListeningAttemptDraft = {
      answers: draft.answers,
      startedAt: draft.startedAt,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(draftStorageKey(testId), JSON.stringify(payload));
  } catch {
    // Storage full or unavailable — the attempt still works in-memory for
    // this session, it just won't survive a reload.
  }
}

export function clearListeningAttemptDraft(testId: string): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(draftStorageKey(testId));
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

export function hasAnyAnswer(answers: Record<number, string>): boolean {
  return Object.values(answers).some((value) => value.trim().length > 0);
}
