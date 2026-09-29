// WRT-04 — local-first persistence for submitted essays and the learner's own
// review of them. The same bootstrap pattern as writingDraftStorage.ts, with
// one structural difference that is the point of this file: a draft is keyed by
// prompt id because a learner has at most one draft per prompt, but a
// submission is keyed by its own minted id, because a learner may sit the same
// prompt many times and every attempt is theirs to keep.
//
// WRT-01 §9 decision 5 deferred the shape of self-review notes and self-check
// ticks to this task, "the local shape first". This is that shape.
//
// Durable, cross-device persistence is WRT-07. Nothing here is a schema — but
// it is written to map cleanly onto BE-02's Attempt/AttemptResponse when WRT-07
// syncs: `text` becomes the one ESSAY response, and the timing fields become
// `startedAt`/`submittedAt`/`timeSpentSeconds` (WRT-01 §7).

import { createDefaultLocalIdFactory } from "../../lib/vocabulary/identity/localId";
import type { WritingCriterionId, WritingTask } from "../../types/writing.types";
import type { WritingDraftMode } from "./writingDraftStorage";

// Bumped only if the saved shape changes in a way future reads must
// distinguish. Reads tolerate a missing field regardless.
export const WRITING_SUBMISSION_SCHEMA_VERSION = 1;

/**
 * One self-check question the learner has ticked, identified by its criterion
 * and its position in that criterion's list.
 *
 * Stored as an explicit pair rather than a flat `"LEXICAL_RESOURCE:2"` string
 * key so that reading it back never needs to parse an identifier — the lesson
 * VOC-08 learned the hard way about ids that carry structure.
 *
 * Only ticked questions are stored. An unticked question is the absence of a
 * record, not a `false`: "I have not considered this yet" and "I considered
 * this and my essay does not do it" are different things, and the product has
 * no way to tell them apart, so it must not claim to.
 */
export type WritingSelfCheckTick = {
  criterionId: WritingCriterionId;
  questionIndex: number;
};

/**
 * The learner's own reading of their own essay. Mutable after submission, by
 * design: re-reading work from a week ago and noticing something new is the
 * whole purpose of the Review screen, so this is not frozen with the essay.
 */
export type WritingSelfReview = {
  ticks: WritingSelfCheckTick[];
  // Free text, the learner's own words. Never generated, never suggested.
  notes: string;
  updatedAt: string;
};

/**
 * A submitted essay. Everything except `selfReview` is frozen at submit:
 * the text the learner handed in, the conditions they sat under, and what
 * the word count actually was. A submission is a record of something that
 * happened, so nothing that happened may be edited afterwards.
 */
export type WritingSubmission = {
  id: string;
  // A content reference (PLAT-02 §3.2), never a key — the prompt lives in Git.
  promptId: string;
  // Denormalised from the prompt so a submission still renders if the prompt
  // is later renamed or retired. WRT-01 §7's reasoning for attempts applies
  // to the thing the learner reads afterwards too.
  task: WritingTask;
  promptTitle: string;
  mode: WritingDraftMode;
  text: string;
  // Stored, not recomputed on read: it is the number the learner was shown at
  // submit. If countWords is ever refined, a finished submission must keep
  // reporting what it reported then — the same reason BE-03 §6.4 stores the
  // band the learner was shown.
  wordCount: number;
  startedAt: string;
  submittedAt: string;
  // Active seconds spent writing, carried from the draft.
  elapsedSeconds: number;
  selfReview?: WritingSelfReview;
  schemaVersion?: number;
};

const STORAGE_PREFIX = "ielts-water:writing-submission";
const INDEX_KEY = "ielts-water:writing-submissions:index";

export const WRITING_SUBMISSIONS_CHANGED_EVENT = "ielts-water:writing-submissions-changed";

const createSubmissionId = createDefaultLocalIdFactory("wsub");

function notifyChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(WRITING_SUBMISSIONS_CHANGED_EVENT));
}

export function getWritingSubmissionKey(submissionId: string): string {
  return `${STORAGE_PREFIX}:${submissionId}`;
}

function isSelfCheckTick(value: unknown): value is WritingSelfCheckTick {
  if (!value || typeof value !== "object") return false;
  const tick = value as Partial<WritingSelfCheckTick>;
  return typeof tick.criterionId === "string" && typeof tick.questionIndex === "number";
}

function isSubmission(value: unknown): value is WritingSubmission {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<WritingSubmission>;
  return (
    typeof row.id === "string" &&
    typeof row.promptId === "string" &&
    (row.task === 1 || row.task === 2) &&
    typeof row.promptTitle === "string" &&
    (row.mode === "TIMED" || row.mode === "UNTIMED") &&
    typeof row.text === "string" &&
    typeof row.wordCount === "number" &&
    typeof row.startedAt === "string" &&
    typeof row.submittedAt === "string" &&
    typeof row.elapsedSeconds === "number"
  );
}

/**
 * An index of submission ids, newest first.
 *
 * Kept rather than scanning `localStorage` keys by prefix, because scanning
 * makes the history's order depend on whatever order the browser hands keys
 * back — which is not specified. The index is the ordering.
 */
function readIndex(): string[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(INDEX_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    // A corrupt index must not take the submissions with it: every essay is
    // still readable by its own key, so an empty history is recoverable where
    // a thrown error on page load is not.
    return [];
  }
}

function writeIndex(ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INDEX_KEY, JSON.stringify(ids));
  } catch {
    // Storage full or blocked. Nothing useful to do here — the caller has
    // already written the submission itself, which is the part that matters.
  }
}

function readSubmissionById(id: string): WritingSubmission | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(getWritingSubmissionKey(id));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSubmission(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function loadWritingSubmission(submissionId: string): WritingSubmission | null {
  return readSubmissionById(submissionId);
}

/**
 * Every submission, newest first. Ids in the index with no readable row are
 * skipped rather than rendered as a gap — the same refusal to fabricate a row
 * that VOC-08's `unresolvedCount` made, applied to a much simpler case.
 */
export function listWritingSubmissions(): WritingSubmission[] {
  const rows: WritingSubmission[] = [];

  for (const id of readIndex()) {
    const row = readSubmissionById(id);
    if (row) rows.push(row);
  }

  return rows;
}

export function listWritingSubmissionsForPrompt(promptId: string): WritingSubmission[] {
  return listWritingSubmissions().filter((row) => row.promptId === promptId);
}

export function countWritingSubmissionsByPrompt(): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const row of listWritingSubmissions()) {
    counts[row.promptId] = (counts[row.promptId] ?? 0) + 1;
  }

  return counts;
}

export type CreateWritingSubmissionInput = Omit<
  WritingSubmission,
  "id" | "submittedAt" | "selfReview" | "schemaVersion"
> & { submittedAt?: string };

/**
 * Writes a submission and puts it at the front of the history.
 *
 * The submission row is written *before* the index, deliberately: if the
 * second write fails, the essay still exists under its own key and can be
 * recovered, whereas an index entry pointing at nothing is a row the history
 * would have to either invent or drop.
 */
export function saveWritingSubmission(
  input: CreateWritingSubmissionInput,
): WritingSubmission | null {
  if (typeof window === "undefined") return null;

  const submission: WritingSubmission = {
    ...input,
    id: createSubmissionId(),
    submittedAt: input.submittedAt ?? new Date().toISOString(),
    schemaVersion: WRITING_SUBMISSION_SCHEMA_VERSION,
  };

  try {
    window.localStorage.setItem(
      getWritingSubmissionKey(submission.id),
      JSON.stringify(submission),
    );
  } catch {
    // Nothing was stored, so nothing may be reported as stored. The caller
    // decides what to tell the learner; it must not be "submitted".
    return null;
  }

  writeIndex([submission.id, ...readIndex().filter((id) => id !== submission.id)]);
  notifyChanged();

  return submission;
}

/**
 * WRT-07 — mirrors a backend-sourced submission (a real Attempt id) into
 * this browser's local storage under that exact id, WITHOUT touching the
 * index: this submission's history entry is the backend attempt itself
 * (read via GET /attempts), not this local index of purely-local
 * submissions, so it must not appear twice. The only reason this exists at
 * all is so `saveWritingSelfReview`/`isSelfCheckTicked` — which stay local
 * per WRT-01 §9 decision 5 — have a row to attach to. A no-op if a row is
 * already there (never overwrites self-review notes the learner already
 * left on a previous visit to this same attempt).
 */
export function mirrorWritingSubmission(submission: WritingSubmission): void {
  if (typeof window === "undefined") return;
  if (readSubmissionById(submission.id)) return;

  try {
    window.localStorage.setItem(getWritingSubmissionKey(submission.id), JSON.stringify(submission));
  } catch {
    // Self-review just won't have anywhere to save for this session — the
    // submission itself (from the backend) is unaffected.
  }
}

/**
 * Replaces the learner's self-review. Returns the updated submission, or
 * `null` if there is nothing at that id — a caller must not assume a write
 * landed.
 *
 * Only `selfReview` is writable. There is deliberately no function here that
 * edits `text`, `wordCount` or any timestamp: a submission records what the
 * learner did under the conditions they chose, and a history that can be
 * rewritten afterwards is not a history.
 */
export function saveWritingSelfReview(
  submissionId: string,
  selfReview: Omit<WritingSelfReview, "updatedAt">,
): WritingSubmission | null {
  const existing = readSubmissionById(submissionId);
  if (!existing) return null;

  const updated: WritingSubmission = {
    ...existing,
    selfReview: {
      ticks: selfReview.ticks.filter(isSelfCheckTick),
      notes: selfReview.notes,
      updatedAt: new Date().toISOString(),
    },
  };

  try {
    window.localStorage.setItem(getWritingSubmissionKey(submissionId), JSON.stringify(updated));
  } catch {
    return null;
  }

  notifyChanged();
  return updated;
}

/**
 * Removes one submission and its index entry. The learner's own essay is
 * theirs to delete; the index is updated even when the row is already gone, so
 * a half-deleted pair cannot linger in the history.
 */
export function deleteWritingSubmission(submissionId: string): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(getWritingSubmissionKey(submissionId));
  } catch {
    // Fall through: the index entry is still worth removing.
  }

  writeIndex(readIndex().filter((id) => id !== submissionId));
  notifyChanged();
}

/**
 * Whether a given self-check question is ticked. A helper rather than inline
 * `.some()` at each call site, because the Review screen asks this once per
 * question per render and the shape of the answer should live next to the
 * shape of the data.
 */
export function isSelfCheckTicked(
  selfReview: WritingSelfReview | undefined,
  criterionId: WritingCriterionId,
  questionIndex: number,
): boolean {
  if (!selfReview) return false;

  return selfReview.ticks.some(
    (tick) => tick.criterionId === criterionId && tick.questionIndex === questionIndex,
  );
}

export function toggleSelfCheckTick(
  ticks: WritingSelfCheckTick[],
  criterionId: WritingCriterionId,
  questionIndex: number,
): WritingSelfCheckTick[] {
  const without = ticks.filter(
    (tick) => !(tick.criterionId === criterionId && tick.questionIndex === questionIndex),
  );

  return without.length === ticks.length ? [...ticks, { criterionId, questionIndex }] : without;
}
