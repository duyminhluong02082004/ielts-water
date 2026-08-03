import type { AttemptAnnotation } from "../../types/learning.types";
import type { ReadingScopeConfig } from "../../types/reading.types";

export type ReadingAttemptMode = "EXAM" | "PRACTICE" | "STUDY";

// Practice Assist Credits: how many hint points a pre-submit Practice
// attempt started with, how many have been spent, and which specific
// hints were already revealed (so reopening one never re-charges).
// `budget` is stored (not just `pointsSpent`) so a resumed attempt keeps
// the exact budget it started with, even if the formula constants used
// to compute it change later.
export type PracticeAssistUsage = {
  budget: number;
  pointsSpent: number;
  revealedHintIds: string[];
};

export type ReadingAttemptDraft = {
  lessonId: string;
  scopeConfig?: ReadingScopeConfig;
  attemptMode?: ReadingAttemptMode;
  answers: Record<number, string>;
  annotations: AttemptAnnotation[];
  startedAt: string;
  timerConfig?: {
    mode: "STRICT_EXAM" | "CUSTOM_PRACTICE" | "UNTIMED";
    durationSeconds: number;
    autoSubmitOnExpire: boolean;
  };
  remainingSecondsAtSave?: number;
  timerDurationSeconds?: number;
  timerMode?: "STRICT_EXAM" | "CUSTOM_PRACTICE" | "UNTIMED";
  autoSubmitOnExpire?: boolean;
  lastActiveQuestionId?: number | null;
  assistUsage?: PracticeAssistUsage;
  savedAt: string;
};

export type ReadingAttemptDraftKeyParams = {
  lessonId: string;
  attemptMode?: ReadingAttemptMode;
  scopeId?: string;
};

const STORAGE_PREFIX = "ielts-water:reading-attempt-draft";

export const READING_DRAFTS_CHANGED_EVENT =
  "ielts-water:reading-drafts-changed";

function notifyReadingDraftsChanged() {
  if (typeof window === "undefined") return;

  window.dispatchEvent(new Event(READING_DRAFTS_CHANGED_EVENT));
}

function getLegacyReadingAttemptDraftKey(lessonId: string) {
  return `${STORAGE_PREFIX}:${lessonId}`;
}

export function getReadingAttemptDraftKey({
  lessonId,
  attemptMode,
  scopeId,
}: ReadingAttemptDraftKeyParams) {
  if (!attemptMode || !scopeId) {
    return getLegacyReadingAttemptDraftKey(lessonId);
  }

  return `${STORAGE_PREFIX}:${lessonId}:${attemptMode}:${scopeId}`;
}

function getReadingAttemptDraftKeyFromDraft(draft: ReadingAttemptDraft) {
  return getReadingAttemptDraftKey({
    lessonId: draft.lessonId,
    attemptMode: draft.attemptMode,
    scopeId: draft.scopeConfig?.scopeId,
  });
}

function readDraftFromKey(key: string) {
  if (typeof window === "undefined") return null;

  const rawDraft = window.localStorage.getItem(key);

  if (!rawDraft) return null;

  try {
    return JSON.parse(rawDraft) as ReadingAttemptDraft;
  } catch {
    window.localStorage.removeItem(key);
    notifyReadingDraftsChanged();
    return null;
  }
}

function draftMatchesKeyParams(
  draft: ReadingAttemptDraft,
  params: ReadingAttemptDraftKeyParams,
) {
  if (draft.lessonId !== params.lessonId) return false;

  if (params.attemptMode && draft.attemptMode !== params.attemptMode) {
    return false;
  }

  if (params.scopeId && draft.scopeConfig?.scopeId !== params.scopeId) {
    return false;
  }

  return true;
}

export function saveReadingAttemptDraft(draft: ReadingAttemptDraft) {
  if (typeof window === "undefined") return;

  const key = getReadingAttemptDraftKeyFromDraft(draft);

  window.localStorage.setItem(
    key,
    JSON.stringify({
      ...draft,
      savedAt: new Date().toISOString(),
    }),
  );

  notifyReadingDraftsChanged();
}

export function loadReadingAttemptDraft(params: ReadingAttemptDraftKeyParams) {
  if (typeof window === "undefined") return null;

  const scopedKey = getReadingAttemptDraftKey(params);
  const scopedDraft = readDraftFromKey(scopedKey);

  if (scopedDraft) {
    return scopedDraft;
  }

  const legacyKey = getLegacyReadingAttemptDraftKey(params.lessonId);
  const legacyDraft = readDraftFromKey(legacyKey);

  if (!legacyDraft) return null;

  if (!draftMatchesKeyParams(legacyDraft, params)) {
    return null;
  }

  return legacyDraft;
}

export function loadReadingAttemptDraftByLesson(lessonId: string) {
  if (typeof window === "undefined") return null;

  const legacyKey = getLegacyReadingAttemptDraftKey(lessonId);

  return readDraftFromKey(legacyKey);
}

export function clearReadingAttemptDraft(params: ReadingAttemptDraftKeyParams) {
  if (typeof window === "undefined") return;

  const scopedKey = getReadingAttemptDraftKey(params);

  window.localStorage.removeItem(scopedKey);
  notifyReadingDraftsChanged();
}

export function clearReadingAttemptDraftFromDraft(draft: ReadingAttemptDraft) {
  if (typeof window === "undefined") return;

  const key = getReadingAttemptDraftKeyFromDraft(draft);

  window.localStorage.removeItem(key);
  notifyReadingDraftsChanged();
}

export function clearReadingAttemptDraftByLesson(lessonId: string) {
  if (typeof window === "undefined") return;

  const keysToRemove = Object.keys(window.localStorage).filter((key) => {
    if (!key.startsWith(STORAGE_PREFIX)) return false;

    const draft = readDraftFromKey(key);

    return draft?.lessonId === lessonId;
  });

  keysToRemove.forEach((key) => {
    window.localStorage.removeItem(key);
  });

  window.localStorage.removeItem(getLegacyReadingAttemptDraftKey(lessonId));
  notifyReadingDraftsChanged();
}

export function listReadingAttemptDraftKeys() {
  if (typeof window === "undefined") return [];

  return Object.keys(window.localStorage).filter((key) =>
    key.startsWith(STORAGE_PREFIX),
  );
}

export function listReadingAttemptDrafts() {
  if (typeof window === "undefined") return [];

  const drafts: ReadingAttemptDraft[] = [];

  for (const key of Object.keys(window.localStorage)) {
    if (!key.startsWith(STORAGE_PREFIX)) continue;

    const parsedDraft = readDraftFromKey(key);

    if (!parsedDraft) continue;

    const hasAnswers = Object.values(parsedDraft.answers ?? {}).some(
      (answer) => typeof answer === "string" && answer.trim(),
    );

    const hasAnnotations = (parsedDraft.annotations ?? []).length > 0;

    if (parsedDraft.lessonId && (hasAnswers || hasAnnotations)) {
      drafts.push(parsedDraft);
    }
  }

  return drafts.sort((firstDraft, secondDraft) => {
    const firstTime = new Date(firstDraft.savedAt).getTime();
    const secondTime = new Date(secondDraft.savedAt).getTime();

    return secondTime - firstTime;
  });
}