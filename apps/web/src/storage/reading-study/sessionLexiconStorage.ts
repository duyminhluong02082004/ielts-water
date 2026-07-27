const SESSION_LEXICON_STORAGE_KEY = "ielts-water:reading-study:session-lexicon";

export type SessionLexiconEntry = {
  lessonId: string;
  entryId: string;
  viewedAt: string;
};

function canUseSessionStorage() {
  return typeof window !== "undefined" && Boolean(window.sessionStorage);
}

function readSessionLexiconEntries(): SessionLexiconEntry[] {
  if (!canUseSessionStorage()) return [];

  try {
    const rawValue = window.sessionStorage.getItem(SESSION_LEXICON_STORAGE_KEY);

    if (!rawValue) return [];

    const parsedValue = JSON.parse(rawValue);

    return Array.isArray(parsedValue) ? parsedValue : [];
  } catch {
    return [];
  }
}

function writeSessionLexiconEntries(entries: SessionLexiconEntry[]) {
  if (!canUseSessionStorage()) return;

  window.sessionStorage.setItem(
    SESSION_LEXICON_STORAGE_KEY,
    JSON.stringify(entries),
  );
}

/**
 * Records that the learner clicked/viewed a lexicon entry this browser tab
 * session. Deliberately uses sessionStorage, not localStorage — this is an
 * ephemeral engagement signal, not a saved word, and should evaporate when
 * the tab closes rather than accumulate forever.
 */
export function recordSessionLexiconView({
  lessonId,
  entryId,
}: {
  lessonId: string;
  entryId: string;
}) {
  const existingEntries = readSessionLexiconEntries();

  // Dedupe by entryId only — never by occurrence/click count. A word
  // clicked (or appearing as multiple passage hotspots) many times must
  // still count as exactly one session-lexicon entry.
  if (
    existingEntries.some(
      (entry) => entry.lessonId === lessonId && entry.entryId === entryId,
    )
  ) {
    return;
  }

  writeSessionLexiconEntries([
    ...existingEntries,
    { lessonId, entryId, viewedAt: new Date().toISOString() },
  ]);
}

export function listSessionLexiconEntryIdsByLesson(lessonId: string) {
  return readSessionLexiconEntries()
    .filter((entry) => entry.lessonId === lessonId)
    .map((entry) => entry.entryId);
}

/**
 * Same records as listSessionLexiconEntryIdsByLesson, but the full entry
 * (with viewedAt) sorted newest-first — for callers that need to show
 * looked-up words in "most recently opened first" order, not just check
 * membership.
 */
export function listSessionLexiconEntriesByLesson(lessonId: string) {
  return readSessionLexiconEntries()
    .filter((entry) => entry.lessonId === lessonId)
    .sort(
      (first, second) =>
        new Date(second.viewedAt).getTime() -
        new Date(first.viewedAt).getTime(),
    );
}
