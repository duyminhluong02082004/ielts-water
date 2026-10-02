import {
  deleteSavedVocabulary,
  listAllSavedVocabulary,
  recordVocabularyReview,
  saveVocabulary,
  updateSavedVocabulary,
  type MistakeWord,
  type ServerReviewMode,
  type ServerSavedVocabulary,
  type ServerVocabularySkill,
  type ServerVocabularySourceKind,
  type ServerVocabularyStatus,
} from "../../api/vocabularyClient";
import {
  appendVocabReviewLogV2,
  applyReviewScheduleById,
  createSavedVocabularyItemId,
  insertSavedVocabularyItem,
  listSavedVocabularyItems,
  listVocabReviewLogsBySavedVocabularyItemId,
  listVocabularyProvenanceRecords,
  removeSavedVocabularyItemById,
  replaceReviewStateById,
  setSavedVocabularyItemFavoriteById,
} from "../../../storage/reading-study/vocabularyIdentityStorage";
import type { SavedLexiconStatus } from "../../../types/readingStudy.types";
import type {
  SavedVocabularyItem,
  VocabularyProvenance,
  VocabularySkill,
  VocabularySourceKind,
} from "../../../types/vocabularyIdentity.types";
import { buildTeacherLexiconMapForClassification } from "../identity/classifyVocabularySource";
import { createDefaultLocalIdFactory } from "../identity/localId";
import { computeNextSchedule } from "../reviewScheduler";
import { loadAllSavedVocabularyItems } from "../vocabularyData";

/**
 * VOC-04 (V5-08) — keeps the browser's saved words and the account's in
 * step, without changing how the rest of the vocabulary code stores them.
 *
 * Sync compares, per word, what each side looks like now with what both
 * looked like at the last sync (the "baseline", kept per account in
 * localStorage). Whichever side moved since is the one that changed:
 * - a word only here is saved to the account, with its schedule and save
 *   time (`initialReviewState`, `savedAt`); a word only on the account is
 *   brought down, under the same id (`clientItemId`);
 * - reviews done here are sent as reviews; reviews done elsewhere replace
 *   the schedule here;
 * - status and favourite follow whichever side changed;
 * - a word deleted on one side is deleted on the other.
 * Folders and collections stay in this browser only.
 *
 * A word synced to one account is never pushed to another account that
 * signs in on the same browser.
 */

export const VOCABULARY_SYNCED_EVENT = "ielts-water:vocabulary-synced";

const STATE_KEY_PREFIX = "ielts-water:vocabulary:sync:";

type Fingerprint = { reviewCount: number; status: SavedLexiconStatus; isFavorite: boolean };
type SyncEntry = { serverId: string; local: Fingerprint; server: Fingerprint };
type SyncState = { version: 1; items: Record<string, SyncEntry>; lastSyncAt: string | null };

export type SyncOutcome = { ok: boolean; changedLocally: boolean };

// --- state -------------------------------------------------------------------

function readState(userId: string): SyncState {
  try {
    const raw = window.localStorage.getItem(STATE_KEY_PREFIX + userId);
    const parsed = raw ? (JSON.parse(raw) as SyncState) : null;
    if (parsed && parsed.version === 1 && parsed.items) return parsed;
  } catch {
    // unreadable state: start over, which re-maps by clientItemId
  }
  return { version: 1, items: {}, lastSyncAt: null };
}

function writeState(userId: string, state: SyncState): void {
  try {
    window.localStorage.setItem(STATE_KEY_PREFIX + userId, JSON.stringify(state));
  } catch {
    // storage full or blocked: the next sync re-maps by clientItemId
  }
}

/** Local ids already synced to a different account on this browser. */
function idsClaimedByOthers(userId: string): Set<string> {
  const claimed = new Set<string>();
  try {
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key?.startsWith(STATE_KEY_PREFIX) || key === STATE_KEY_PREFIX + userId) continue;
      const other = JSON.parse(window.localStorage.getItem(key) ?? "{}") as Partial<SyncState>;
      for (const id of Object.keys(other.items ?? {})) claimed.add(id);
    }
  } catch {
    // ignore: worst case a shared-browser word is offered to this account too
  }
  return claimed;
}

// --- mapping -----------------------------------------------------------------

const toServerStatus = (status: SavedLexiconStatus) => status.toUpperCase() as ServerVocabularyStatus;
const toLocalStatus = (status: ServerVocabularyStatus) => status.toLowerCase() as SavedLexiconStatus;
const toServerSkill = (skill: VocabularySkill) => skill.toUpperCase() as ServerVocabularySkill;
const toLocalSkill = (skill: ServerVocabularySkill) => skill.toLowerCase() as VocabularySkill;

const SOURCE_KIND_TO_SERVER: Record<VocabularySourceKind, ServerVocabularySourceKind> = {
  teacher: "TEACHER_LEXICON",
  manual: "MANUAL_SELECTION",
  quick_translate: "QUICK_TRANSLATE",
  mistake: "MISTAKE_EXPLANATION",
  // Only reachable when a word brought down from the account was since
  // removed there while this browser lost its sync state.
  account: "MANUAL_SELECTION",
};

const clampDifficulty = (value: number) => Math.min(5, Math.max(1, Math.round(value || 3))) as 1 | 2 | 3 | 4 | 5;
const clampInterval = (value: number | undefined) => Math.min(365, Math.max(0, Math.round(value ?? 0)));

function localFingerprint(item: SavedVocabularyItem): Fingerprint {
  return { reviewCount: item.reviewCount || 0, status: item.status || "new", isFavorite: item.isFavorite === true };
}

function serverFingerprint(row: ServerSavedVocabulary): Fingerprint {
  return { reviewCount: row.reviewCount, status: toLocalStatus(row.status), isFavorite: row.isFavorite };
}

function adoptServerState(localId: string, row: ServerSavedVocabulary): void {
  replaceReviewStateById(localId, {
    status: toLocalStatus(row.status),
    difficulty: clampDifficulty(row.difficulty),
    reviewCount: row.reviewCount,
    correctCount: row.correctCount,
    wrongCount: row.wrongCount,
    lastReviewedAt: row.lastReviewedAt ?? undefined,
    nextReviewAt: row.nextReviewAt ?? undefined,
    reviewIntervalDays: row.reviewIntervalDays ?? undefined,
  });
}

function truncate(value: string | undefined, max: number): string | undefined {
  return value && value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

// --- one sync ------------------------------------------------------------------

let running: Promise<SyncOutcome> | null = null;

/** Runs one sync for the signed-in account. Concurrent calls share one run; other tabs wait their turn. */
export function syncVocabulary(userId: string): Promise<SyncOutcome> {
  if (typeof window === "undefined") return Promise.resolve({ ok: false, changedLocally: false });
  if (running) return running;
  const run = async () => {
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    const outcome = locks
      ? await locks.request("ielts-water-vocabulary-sync", () => syncOnce(userId))
      : await syncOnce(userId);
    if (outcome.changedLocally) window.dispatchEvent(new Event(VOCABULARY_SYNCED_EVENT));
    return outcome;
  };
  running = run().finally(() => {
    running = null;
  });
  return running;
}

async function syncOnce(userId: string): Promise<SyncOutcome> {
  const remote = await listAllSavedVocabulary();
  if (!remote.ok) return { ok: false, changedLocally: false };

  const state = readState(userId);
  const claimed = idsClaimedByOthers(userId);
  const remoteById = new Map(remote.data.map((row) => [row.id, row]));
  const remoteByClientId = new Map(remote.data.map((row) => [row.clientItemId, row]));
  const localItems = new Map(listSavedVocabularyItems().map((item) => [item.id, item]));
  let changedLocally = false;
  let failed = false;

  // 1. Words seen at the last sync.
  for (const [localId, entry] of Object.entries(state.items)) {
    const local = localItems.get(localId);
    const server = remoteById.get(entry.serverId);
    if (!local && !server) {
      delete state.items[localId];
    } else if (!local && server) {
      const removed = await deleteSavedVocabulary(server.id);
      if (removed.ok || removed.status === 404) delete state.items[localId];
      else failed = true;
    } else if (local && !server) {
      removeSavedVocabularyItemById(localId);
      delete state.items[localId];
      changedLocally = true;
    } else if (local && server) {
      const result = await reconcile(local, server, entry);
      if (result === null) failed = true;
      else {
        state.items[localId] = result.entry;
        changedLocally ||= result.changedLocally;
      }
    }
  }

  // 2. Words only in this browser.
  const unified = new Map(loadAllSavedVocabularyItems().map((item) => [item.savedVocabularyItemId, item]));
  const provenanceById = new Map<string, VocabularyProvenance>();
  for (const provenance of listVocabularyProvenanceRecords()) {
    if (!provenanceById.has(provenance.savedVocabularyItemId)) provenanceById.set(provenance.savedVocabularyItemId, provenance);
  }
  for (const local of localItems.values()) {
    if (state.items[local.id] || claimed.has(local.id)) continue;

    const existing = remoteByClientId.get(local.id);
    if (existing) {
      // Saved before, sync state lost: map it again and reconcile from there.
      const baseline: SyncEntry = { serverId: existing.id, local: serverFingerprint(existing), server: serverFingerprint(existing) };
      const result = await reconcile(local, existing, baseline);
      if (result === null) failed = true;
      else {
        state.items[local.id] = result.entry;
        changedLocally ||= result.changedLocally;
      }
      continue;
    }

    const provenance = provenanceById.get(local.id);
    const display = unified.get(local.id);
    if (!provenance || !display) continue; // not resolvable here: nothing safe to send
    const saved = await saveVocabulary({
      term: local.term,
      clientItemId: local.id,
      savedAt: local.createdAt,
      provenance: {
        skill: toServerSkill(provenance.skill),
        sourceKind: SOURCE_KIND_TO_SERVER[provenance.sourceKind],
        contentRef: {
          lessonId: provenance.sourceRef,
          ...(provenance.authoredContentRef || provenance.occurrenceRef
            ? { entryId: provenance.authoredContentRef || provenance.occurrenceRef }
            : {}),
        },
        payload: {
          translation: truncate(display.meaningVi, 600),
          contextSentence: truncate(display.contextSentence, 1200),
          // Only a real title: the display falls back to a lesson id it cannot name.
          lessonTitle: display.lessonTitle !== provenance.sourceRef ? truncate(display.lessonTitle, 200) : undefined,
        },
        encounteredAt: provenance.encounteredAt,
      },
      initialReviewState: {
        status: toServerStatus(local.status || "new"),
        difficulty: clampDifficulty(local.difficulty),
        reviewCount: local.reviewCount || 0,
        correctCount: local.correctCount || 0,
        wrongCount: local.wrongCount || 0,
        lastReviewedAt: local.lastReviewedAt ?? null,
        nextReviewAt: local.nextReviewAt ?? null,
        reviewIntervalDays: local.reviewIntervalDays === undefined ? null : clampInterval(local.reviewIntervalDays),
      },
    });
    if (!saved.ok) {
      failed = true;
      continue;
    }
    let row = saved.data;
    if (local.isFavorite) {
      const favorite = await updateSavedVocabulary(row.id, { isFavorite: true });
      if (favorite.ok) row = favorite.data;
    }
    remoteByClientId.set(row.clientItemId, row);
    state.items[local.id] = { serverId: row.id, local: localFingerprint(local), server: serverFingerprint(row) };
  }

  // 3. Words only on the account: bring them down under the same id.
  const teacherMap = buildTeacherLexiconMapForClassification();
  for (const row of remote.data) {
    if (state.items[row.clientItemId] || localItems.has(row.clientItemId)) continue;
    const imported = importServerWord(row, teacherMap);
    if (!imported) continue;
    state.items[row.clientItemId] = { serverId: row.id, local: serverFingerprint(row), server: serverFingerprint(row) };
    changedLocally = true;
  }

  state.lastSyncAt = new Date().toISOString();
  writeState(userId, state);
  return { ok: !failed, changedLocally };
}

/** Brings one side's changes since the baseline to the other. null: a request failed, try again next sync. */
async function reconcile(
  local: SavedVocabularyItem,
  server: ServerSavedVocabulary,
  entry: SyncEntry,
): Promise<{ entry: SyncEntry; changedLocally: boolean } | null> {
  let row = server;
  let changedLocally = false;
  const localReviews = (local.reviewCount || 0) - entry.local.reviewCount;
  const serverReviews = server.reviewCount - entry.server.reviewCount;

  if (localReviews > 0) {
    // The reviews done here since the last sync, oldest first. A production
    // credit was already sent when it happened, so it is not sent again.
    const logs = listVocabReviewLogsBySavedVocabularyItemId(local.id)
      .filter((log) => log.grade !== undefined && log.mode !== "production")
      .sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt))
      .slice(-localReviews);
    for (const log of logs) {
      const sent = await recordVocabularyReview(row.id, {
        mode: log.mode.toUpperCase() as ServerReviewMode,
        result: log.result.toUpperCase() as "CORRECT" | "WRONG" | "FORGOT" | "EASY",
        reviewedAt: log.reviewedAt,
        // The schedule the learner sees now is the one the account keeps.
        schedule: {
          status: toServerStatus(local.status || "learning"),
          difficulty: clampDifficulty(local.difficulty),
          nextReviewAt: local.nextReviewAt ?? log.reviewedAt,
          reviewIntervalDays: clampInterval(local.reviewIntervalDays),
        },
      });
      if (!sent.ok) return null;
      row = sent.data;
    }
  }

  if (serverReviews > 0) {
    // Reviewed on another device (as well): take the account's schedule and counts.
    adoptServerState(local.id, row);
    changedLocally = true;
  } else if (localReviews <= 0 && serverReviews <= 0) {
    if (local.status !== entry.local.status) {
      const updated = await updateSavedVocabulary(row.id, { status: toServerStatus(local.status) });
      if (!updated.ok) return null;
      row = updated.data;
    } else if (row.status !== toServerStatus(entry.server.status)) {
      adoptServerState(local.id, row);
      changedLocally = true;
    }
  }

  const localFavorite = local.isFavorite === true;
  if (localFavorite !== entry.local.isFavorite) {
    if (row.isFavorite !== localFavorite) {
      const updated = await updateSavedVocabulary(row.id, { isFavorite: localFavorite });
      if (!updated.ok) return null;
      row = updated.data;
    }
  } else if (row.isFavorite !== entry.server.isFavorite && row.isFavorite !== localFavorite) {
    setSavedVocabularyItemFavoriteById(local.id, row.isFavorite);
    changedLocally = true;
  }

  const after = listSavedVocabularyItems().find((item) => item.id === local.id) ?? local;
  return { entry: { serverId: row.id, local: localFingerprint(after), server: serverFingerprint(row) }, changedLocally };
}

function importServerWord(row: ServerSavedVocabulary, teacherMap: ReturnType<typeof buildTeacherLexiconMapForClassification>): boolean {
  const source = row.provenance[0];
  if (!source) return false;
  const payload = (source.payload ?? {}) as { translation?: unknown; contextSentence?: unknown; lessonTitle?: unknown };
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);
  const entryId = source.contentRef.entryId;

  let provenance: Omit<VocabularyProvenance, "id" | "savedVocabularyItemId">;
  const base = { skill: toLocalSkill(source.skill), sourceRef: source.contentRef.lessonId, encounteredAt: source.encounteredAt };
  if (source.sourceKind === "TEACHER_LEXICON" && entryId && teacherMap.has(entryId)) {
    // The lexicon entry ships with the app, so it shows in full here too.
    provenance = { ...base, sourceKind: "teacher", authoredContentRef: entryId };
  } else {
    provenance = {
      ...base,
      sourceKind: source.sourceKind === "MISTAKE_EXPLANATION" ? "mistake" : "account",
      snapshot: { meaningVi: text(payload.translation), contextSentence: text(payload.contextSentence), lessonTitle: text(payload.lessonTitle) },
    };
  }

  return insertSavedVocabularyItem(
    {
      id: row.clientItemId,
      term: row.term,
      normalizedTerm: row.term.trim().toLowerCase(),
      status: toLocalStatus(row.status),
      difficulty: clampDifficulty(row.difficulty),
      reviewCount: row.reviewCount,
      correctCount: row.correctCount,
      wrongCount: row.wrongCount,
      lastReviewedAt: row.lastReviewedAt ?? undefined,
      nextReviewAt: row.nextReviewAt ?? undefined,
      reviewIntervalDays: row.reviewIntervalDays ?? undefined,
      isFavorite: row.isFavorite,
      createdAt: row.savedAt,
    },
    provenance,
  );
}

// --- VOC-11: saving a mistake word, crediting a word used ---------------------

/** Saves a word from a wrong answer's explanation, here and on the account. */
export async function saveMistakeWord(userId: string, word: MistakeWord): Promise<SyncOutcome> {
  const now = new Date().toISOString();
  insertSavedVocabularyItem(
    {
      id: createSavedVocabularyItemId(),
      term: word.term,
      normalizedTerm: word.term.trim().toLowerCase(),
      status: "new",
      difficulty: 3,
      reviewCount: 0,
      correctCount: 0,
      wrongCount: 0,
      createdAt: now,
    },
    {
      skill: toLocalSkill(word.skill),
      sourceRef: word.lessonId,
      sourceKind: "mistake",
      occurrenceRef: `q${word.questionNumber}`,
      encounteredAt: now,
      snapshot: { meaningVi: word.meaning || undefined, contextSentence: word.context ?? undefined, lessonTitle: word.lessonTitle ?? undefined },
    },
  );
  window.dispatchEvent(new Event(VOCABULARY_SYNCED_EVENT));
  return syncVocabulary(userId);
}

export type CreditOutcome = "credited" | "already" | "failed";

/**
 * Counts a saved word used in the learner's own essay or spoken answer as a
 * successful review — once per attempt (the server refuses a second one).
 */
export async function creditWordUse(userId: string, serverId: string, attemptId: string): Promise<CreditOutcome> {
  // Bring both sides level first, so the schedule moves on from the latest state.
  await syncVocabulary(userId);
  const state = readState(userId);
  const localId = Object.entries(state.items).find(([, entry]) => entry.serverId === serverId)?.[0];
  const local = localId ? listSavedVocabularyItems().find((item) => item.id === localId) : undefined;
  if (!localId || !local) return "failed";

  const now = new Date();
  const outcome = computeNextSchedule({
    grade: "good",
    state: { intervalDays: local.reviewIntervalDays ?? 0, difficulty: local.difficulty, reviewCount: local.reviewCount, status: local.status },
    now,
  });
  const sent = await recordVocabularyReview(serverId, {
    mode: "PRODUCTION",
    result: "CORRECT",
    reviewedAt: now.toISOString(),
    contextRef: attemptId,
    schedule: {
      status: toServerStatus(outcome.status),
      difficulty: outcome.difficulty,
      nextReviewAt: outcome.nextReviewAt,
      reviewIntervalDays: clampInterval(outcome.intervalDays),
    },
  });
  if (!sent.ok) return sent.code === "ALREADY_COUNTED" ? "already" : "failed";

  appendVocabReviewLogV2({
    id: createDefaultLocalIdFactory("review")(),
    savedVocabularyItemId: localId,
    mode: "production",
    result: "correct",
    reviewedAt: now.toISOString(),
  });
  applyReviewScheduleById(localId, {
    result: "correct",
    status: outcome.status,
    difficulty: outcome.difficulty,
    nextReviewAt: outcome.nextReviewAt,
    reviewIntervalDays: outcome.intervalDays,
    reviewedAt: now.toISOString(),
  });
  const after = listSavedVocabularyItems().find((item) => item.id === localId);
  if (after) {
    state.items[localId] = { serverId, local: localFingerprint(after), server: serverFingerprint(sent.data) };
    writeState(userId, state);
  }
  window.dispatchEvent(new Event(VOCABULARY_SYNCED_EVENT));
  return "credited";
}

/** The local id of a word on the account, once it has been synced here. */
export function localIdForServerWord(userId: string, serverId: string): string | null {
  if (typeof window === "undefined") return null;
  return Object.entries(readState(userId).items).find(([, entry]) => entry.serverId === serverId)?.[0] ?? null;
}
