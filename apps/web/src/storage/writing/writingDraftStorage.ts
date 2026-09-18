// Local-first draft persistence for the Writing workspace — the same
// bootstrap pattern Reading used in storage/reading-exam/attemptDraftStorage.ts
// before any backend existed. One draft per prompt, keyed by prompt id (a
// content reference, PLAT-02 §3.2), written to localStorage, with a change
// event so a list page can show "bản nháp đang có" without polling.
//
// Durable, cross-device persistence is WRT-07. Nothing here is a schema.

export type WritingDraftMode = "TIMED" | "UNTIMED";

// Bumped only if the saved shape changes in a way future reads must
// distinguish. Reads tolerate a missing field regardless.
export const WRITING_DRAFT_SCHEMA_VERSION = 1;

export type WritingDraft = {
  promptId: string;
  mode: WritingDraftMode;
  text: string;
  startedAt: string;
  // Active seconds accumulated across every sitting, as of the last save.
  // The workspace ticks from here on resume, so time away from the page
  // does not count — a practice tool measures time spent writing, not time
  // since the tab was opened.
  elapsedSeconds: number;
  savedAt: string;
  schemaVersion?: number;
};

const STORAGE_PREFIX = "ielts-water:writing-draft";

export const WRITING_DRAFTS_CHANGED_EVENT = "ielts-water:writing-drafts-changed";

function notifyWritingDraftsChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(WRITING_DRAFTS_CHANGED_EVENT));
}

export function getWritingDraftKey(promptId: string) {
  return `${STORAGE_PREFIX}:${promptId}`;
}

function isWritingDraft(value: unknown): value is WritingDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<WritingDraft>;
  return (
    typeof draft.promptId === "string" &&
    (draft.mode === "TIMED" || draft.mode === "UNTIMED") &&
    typeof draft.text === "string" &&
    typeof draft.startedAt === "string" &&
    typeof draft.elapsedSeconds === "number" &&
    typeof draft.savedAt === "string"
  );
}

function readDraftFromKey(key: string): WritingDraft | null {
  if (typeof window === "undefined") return null;

  const raw = window.localStorage.getItem(key);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isWritingDraft(parsed)) return parsed;
  } catch {
    // fall through — malformed value is removed below
  }

  // A value that is present but not a draft is worse than none: it would
  // shadow a fresh start forever. Remove it and say so.
  window.localStorage.removeItem(key);
  notifyWritingDraftsChanged();
  return null;
}

export function loadWritingDraft(promptId: string): WritingDraft | null {
  return readDraftFromKey(getWritingDraftKey(promptId));
}

export function saveWritingDraft(
  draft: Omit<WritingDraft, "savedAt" | "schemaVersion">,
): WritingDraft {
  const saved: WritingDraft = {
    ...draft,
    savedAt: new Date().toISOString(),
    schemaVersion: WRITING_DRAFT_SCHEMA_VERSION,
  };

  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      getWritingDraftKey(draft.promptId),
      JSON.stringify(saved),
    );
    notifyWritingDraftsChanged();
  }

  return saved;
}

export function clearWritingDraft(promptId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(getWritingDraftKey(promptId));
  notifyWritingDraftsChanged();
}

export function listWritingDrafts(): WritingDraft[] {
  if (typeof window === "undefined") return [];

  const drafts: WritingDraft[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key || !key.startsWith(`${STORAGE_PREFIX}:`)) continue;
    const draft = readDraftFromKey(key);
    if (draft) drafts.push(draft);
  }
  return drafts;
}

// A draft with no words in it is a started sitting, not saved work. The
// list page uses this to decide whether "resume" means anything.
export function hasDraftProgress(draft: WritingDraft) {
  return draft.text.trim().length > 0;
}
