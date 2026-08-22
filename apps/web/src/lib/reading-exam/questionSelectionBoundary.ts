// Batch 4: question-region target resolution for Manual Lexicon capture in
// canonical Review. Deliberately mirrors — rather than imports —
// SelectionToolbar's already-proven resolveSelectionTarget pattern (same
// data-question-region-* attributes, same regionKind-then-branch shape).
// Not extracted as a shared import from SelectionToolbar.tsx because that
// component is the Practice/Exam-facing highlight/note toolbar — Batch 4
// must not touch it (no Practice/Exam behavior change), so this is a
// fresh, standalone copy scoped to exactly the three regions Manual
// Lexicon supports, not a refactor of the existing one. See the Batch 4
// audit's Part G for why this is judged the smallest safe reuse rather
// than a shared-module extraction.
//
// The boundary lookup itself (finding the nearest data-question-region
// ancestor) is NOT exported here — it lives inline in
// ReviewVocabularySelection.tsx's findSelectionBoundary, which needs to
// recognize a passage paragraph OR a question region in one combined
// closest() call (mirroring SelectionToolbar's own findAnnotatableBoundary
// shape). A question-only boundary finder would be redundant with that,
// since every real caller needs the combined check.
//
// GROUP_INSTRUCTION is deliberately unrecognized here (falls through to
// null) — Batch 4's locked region scope defers group instructions, so a
// selection landing on one simply produces no popover, exactly like any
// other unsupported/cross-boundary selection.

export type QuestionSelectionBoundaryTarget =
  | { scope: "QUESTION_STEM"; questionId: number }
  | { scope: "ANSWER_OPTION"; questionId: number; optionKey: string }
  | { scope: "GROUP_OPTION"; groupId: string; optionKey: string };

export function resolveQuestionSelectionTarget(
  boundary: HTMLElement,
): QuestionSelectionBoundaryTarget | null {
  const regionKind = boundary.dataset.questionRegionKind;
  const questionIdRaw = boundary.dataset.questionId;
  const groupId = boundary.dataset.questionGroupId;
  const optionKey = boundary.dataset.questionOptionKey;

  if (regionKind === "stem" && questionIdRaw) {
    return { scope: "QUESTION_STEM", questionId: Number(questionIdRaw) };
  }

  if (regionKind === "option" && questionIdRaw && optionKey) {
    return {
      scope: "ANSWER_OPTION",
      questionId: Number(questionIdRaw),
      optionKey,
    };
  }

  if (regionKind === "group-option" && groupId && optionKey) {
    return { scope: "GROUP_OPTION", groupId, optionKey };
  }

  return null;
}
