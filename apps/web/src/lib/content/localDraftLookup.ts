/**
 * ADM-02 — does this device hold a draft of the lesson that was begun BEFORE an admin hid it?
 *
 * Reading, Listening and Writing keep the learner's work in this browser until submit, so after a
 * hide the page asks here (inside the 24 h grace window) before letting the learner finish it.
 * Pure over a `Storage`-like object so it can be tested without a browser. The key formats mirror
 * the three storage modules (kept in step by `npm run verify:local-draft-gate`, which round-trips
 * their real save functions):
 *   Reading   `ielts-water:reading-attempt-draft[:<lessonId>[:<attemptMode>:<scopeId>]]`  JSON { lessonId, startedAt: ISO }
 *   Listening `ielts-water-listening-draft-<slug>` and `…-<slug>:section-<n>`              JSON { startedAt: ms }
 *   Writing   `ielts-water:writing-draft:<promptId>`                                        JSON { promptId, startedAt: ISO }
 */
export type DraftStorage = Pick<Storage, "length" | "key" | "getItem">;

/** The API only honours a draft begun within this long before the hide (see DRAFT_GRACE_MS there). */
export const DRAFT_LOOKBACK_MS = 24 * 60 * 60 * 1000;

const READING_PREFIX = "ielts-water:reading-attempt-draft";
const LISTENING_PREFIX = "ielts-water-listening-draft-";

function keysOf(storage: DraftStorage): string[] {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key) keys.push(key);
  }
  return keys;
}

function readJson(storage: DraftStorage, key: string): Record<string, unknown> | null {
  try {
    const raw = storage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function timeOf(value: unknown): number | null {
  const time = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(time) ? null : time;
}

/** `hiddenAtMs`: when the item was hidden; only a draft begun before it, and not more than 24 h before it, qualifies (the same bounds the API applies; a later one is a new start). */
export function hasDraftBegunBefore(skill: "READING" | "LISTENING" | "WRITING", slug: string, storage: DraftStorage, hiddenAtMs: number): boolean {
  const before = (value: unknown) => {
    const time = timeOf(value);
    return time !== null && time < hiddenAtMs && time >= hiddenAtMs - DRAFT_LOOKBACK_MS;
  };
  const keys = keysOf(storage);

  if (skill === "READING") {
    // Current drafts are keyed by lesson + mode + scope; the legacy key has the lesson only. Read every
    // reading draft and match on the lessonId inside it rather than guessing the key.
    return keys.filter((key) => key === READING_PREFIX || key.startsWith(`${READING_PREFIX}:`)).some((key) => {
      const draft = readJson(storage, key);
      // A stored original start that does not parse is ignored (same rule as resumeStartTimes).
      return draft?.lessonId === slug && before(timeOf(draft.originalStartedAt) !== null ? draft.originalStartedAt : draft.startedAt);
    });
  }

  if (skill === "LISTENING") {
    // A full test is stored under `slug`, a section practice under `slug:section-<n>`.
    return keys
      .filter((key) => key === `${LISTENING_PREFIX}${slug}` || key.startsWith(`${LISTENING_PREFIX}${slug}:section-`))
      .some((key) => before(readJson(storage, key)?.startedAt));
  }

  const draft = readJson(storage, `ielts-water:writing-draft:${slug}`);
  return draft?.promptId === slug && before(draft.startedAt);
}
