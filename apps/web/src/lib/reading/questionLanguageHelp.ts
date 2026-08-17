import type {
  QuestionLanguageHelpEntry,
  QuestionLanguageHelpTarget,
} from "../../types/reading.types";

// Question Language Help (Reading — Question Language Help & Assist
// Economy V1). Pure, economy-agnostic identity/lookup logic — no
// dependency on Practice Assist Credits, PracticeAssistUsage, or any
// reading-exam module, mirroring why sentenceHelpReadiness.ts lives here
// rather than in lib/reading-exam/: this module may eventually be needed
// by a non-exam consumer (e.g. a future Study surface or an authoring
// validator) that must not pull in the credit economy to ask "does this
// unit have Language Help?". Cost/reveal/spend logic lives in
// lib/reading-exam/practiceAssistEconomy.ts instead.

// Namespaced so it can never collide with paragraph-gist:/sentence-help:/
// teacher-lexicon: hint ids from the existing Practice Assist Credits
// hint types. The three branches are collision-safe by construction —
// each starts with a different literal segment.
export function getQuestionLanguageHelpHintId(
  target: QuestionLanguageHelpTarget,
): string {
  if (target.scope === "QUESTION_STEM") {
    return `question-language:question-stem:${target.questionId}`;
  }

  if (target.scope === "ANSWER_OPTION") {
    return `question-language:answer-option:${target.questionId}:${target.optionKey}`;
  }

  return `question-language:group-option:${target.groupId}:${target.optionKey}`;
}

function doesTargetMatch(
  a: QuestionLanguageHelpTarget,
  b: QuestionLanguageHelpTarget,
): boolean {
  if (a.scope !== b.scope) return false;

  if (a.scope === "QUESTION_STEM" && b.scope === "QUESTION_STEM") {
    return a.questionId === b.questionId;
  }

  if (a.scope === "ANSWER_OPTION" && b.scope === "ANSWER_OPTION") {
    return a.questionId === b.questionId && a.optionKey === b.optionKey;
  }

  if (a.scope === "GROUP_OPTION" && b.scope === "GROUP_OPTION") {
    return a.groupId === b.groupId && a.optionKey === b.optionKey;
  }

  return false;
}

// Exact-target lookup. Linear scan is deliberate, not a Map keyed by a
// precomputed hint id — entry counts per lesson are small (tens, not
// thousands; see the V1 coverage audit), and this keeps the function
// usable directly against raw authored data without forcing every caller
// to also import getQuestionLanguageHelpHintId just to build a lookup key.
export function findQuestionLanguageHelpEntry(
  entries: QuestionLanguageHelpEntry[],
  target: QuestionLanguageHelpTarget,
): QuestionLanguageHelpEntry | undefined {
  return entries.find((entry) => doesTargetMatch(entry.target, target));
}

// Stable pool identity for a group's shared option pool (Matching
// Headings' headings, Multiple Selection's shared options, Matching
// Features' feature list, Matching Sentence Endings' candidate endings).
export function getGroupOptionPoolId(groupId: string): string {
  return `group:${groupId}`;
}

// Stable pool identity for one question's own units. For a
// non-Multiple-Choice question this pool only ever has a QUESTION_STEM
// member (a trivial pool of 1). For Multiple Choice it naturally merges
// the stem with that same question's own authored ANSWER_OPTION entries,
// because only Multiple Choice ever has both scopes sharing one
// questionId — no question-type branching needed anywhere in this file.
export function getQuestionPoolId(questionId: number): string {
  return `question:${questionId}`;
}

// Exported so callers holding a specific unit's target (not just a raw
// groupId/questionId) can reach its pool directly — e.g. resolving one
// authored entry's cost/reveal state against the pool it belongs to.
export function getQuestionLanguageHelpPoolId(
  target: QuestionLanguageHelpTarget,
): string {
  if (target.scope === "GROUP_OPTION") return getGroupOptionPoolId(target.groupId);

  return getQuestionPoolId(target.questionId);
}

export type QuestionLanguageHelpPool = {
  poolId: string;
  // Namespaced hint ids of every authored member, in authoring order.
  memberHintIds: string[];
};

// Groups every authored entry into its pool, keyed by poolId (see
// getGroupOptionPoolId/getQuestionPoolId above — callers who only know a
// specific unit's target can reach the same pool via
// pools.get(getPoolIdForTarget-equivalent) using those two helpers
// directly, since a target always determines exactly one pool id).
export function buildQuestionLanguageHelpPools(
  entries: QuestionLanguageHelpEntry[],
): Map<string, QuestionLanguageHelpPool> {
  const pools = new Map<string, QuestionLanguageHelpPool>();

  for (const entry of entries) {
    const poolId = getQuestionLanguageHelpPoolId(entry.target);
    const hintId = getQuestionLanguageHelpHintId(entry.target);

    const existingPool = pools.get(poolId);

    if (existingPool) {
      existingPool.memberHintIds.push(hintId);
    } else {
      pools.set(poolId, { poolId, memberHintIds: [hintId] });
    }
  }

  return pools;
}
