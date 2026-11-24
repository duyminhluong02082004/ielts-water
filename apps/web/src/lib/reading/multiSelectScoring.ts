// ---------------------------------------------------------------------------
// "Choose N letters" (MULTIPLE_SELECTION) scoring — order-independent.
//
// The learner picks N letters for one group; the group stores them on its N
// question ids. IELTS gives one mark per correct letter in ANY order, but
// every downstream judge compares question-by-question against that slot's
// own key. So the group's letters are canonicalised onto the slots: each
// correct letter lands on the question whose key it is, and wrong letters
// fill the remaining slots. After that every per-question comparison (score,
// review colours, synced attempt, server re-check) agrees.
//
// Pure and string-only, like answerScoring.ts. Duplicates count once, blanks
// stay blank (and wrong). Marks = number of distinct correct letters.
// ---------------------------------------------------------------------------

import { normalizeReadingAnswerForScoring } from "./answerScoring";

export type MultiSelectSlot = { id: number; correctAnswer: string };

export function isMultiSelectGroup(group: {
  questionType?: string;
  rendererType?: string;
}): boolean {
  // Same rule as the API (canonicalizeMultiSelectAnswers): questionType only.
  return group.questionType === "MULTIPLE_SELECTION";
}

/**
 * Re-assigns the letters held by `slots` so correct letters sit on their own
 * question. Returns an answer per slot id (empty string for an empty slot).
 */
export function canonicalizeMultiSelectSlots(
  slots: MultiSelectSlot[],
  answers: Record<number, string | undefined>,
): Record<number, string> {
  const selected: string[] = [];
  const seen = new Set<string>();

  for (const slot of slots) {
    const value = answers[slot.id];
    if (!value || !value.trim()) continue;
    const key = normalizeReadingAnswerForScoring(value);
    if (seen.has(key)) continue;
    seen.add(key);
    selected.push(value.trim());
  }

  const result: Record<number, string> = {};
  const used = new Set<string>();

  for (const slot of slots) {
    const key = normalizeReadingAnswerForScoring(slot.correctAnswer);
    const match = selected.find(
      (value) => normalizeReadingAnswerForScoring(value) === key,
    );
    if (match !== undefined && !used.has(key)) {
      result[slot.id] = match;
      used.add(key);
    } else {
      result[slot.id] = "";
    }
  }

  const leftovers = selected.filter(
    (value) => !used.has(normalizeReadingAnswerForScoring(value)),
  );

  for (const slot of slots) {
    if (result[slot.id] !== "") continue;
    const next = leftovers.shift();
    if (next === undefined) break;
    result[slot.id] = next;
  }

  return result;
}

/**
 * Canonicalises every multi-select group in `answers`. Questions outside any
 * such group, and group questions missing from `questions` (out of scope),
 * are returned untouched. Never mutates the input.
 */
export function canonicalizeReadingMultiSelectAnswers(
  questions: { id: number; correctAnswer: string }[],
  groups: { questionType?: string; rendererType?: string; questionIds: number[] }[],
  answers: Record<number, string>,
): Record<number, string> {
  const next: Record<number, string> = { ...answers };
  const byId = new Map(questions.map((question) => [question.id, question]));

  for (const group of groups) {
    if (!isMultiSelectGroup(group)) continue;

    const slots = group.questionIds
      .map((id) => byId.get(id))
      .filter((question): question is { id: number; correctAnswer: string } =>
        Boolean(question),
      )
      .map((question) => ({ id: question.id, correctAnswer: question.correctAnswer }));

    if (slots.length === 0) continue;

    Object.assign(next, canonicalizeMultiSelectSlots(slots, answers));
  }

  return next;
}

export function getMultiSelectQuestionIds(
  groups: { questionType?: string; rendererType?: string; questionIds: number[] }[],
): Set<number> {
  const ids = new Set<number>();
  for (const group of groups) {
    if (isMultiSelectGroup(group)) group.questionIds.forEach((id) => ids.add(id));
  }
  return ids;
}
