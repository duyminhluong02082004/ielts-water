// Batch 4: question-region target resolution for Manual Lexicon capture in
// canonical Review. Deliberately mirrors — rather than imports —
// SelectionToolbar's already-proven resolveSelectionTarget pattern (same
// data-question-region-* attributes, same regionKind-then-branch shape).
// Not extracted as a shared import from SelectionToolbar.tsx because that
// component is the Practice/Exam-facing highlight/note toolbar — Batch 4
// must not touch it (no Practice/Exam behavior change), so this is a
// fresh, standalone copy scoped to exactly the regions Manual Lexicon
// supports, not a refactor of the existing one. See the Batch 4 audit's
// Part G for why this is judged the smallest safe reuse rather than a
// shared-module extraction.
//
// The boundary lookup itself (finding the nearest data-question-region
// ancestor) is NOT exported here — it lives inline in
// ReviewVocabularySelection.tsx's findSelectionBoundary, which needs to
// recognize a passage paragraph OR a question region in one combined
// closest() call (mirroring SelectionToolbar's own findAnnotatableBoundary
// shape). A question-only boundary finder would be redundant with that,
// since every real caller needs the combined check.
//
// Batch 7: GROUP_INSTRUCTION, QUESTION_EVIDENCE, and QUESTION_GUIDANCE are
// now recognized (Batch 4's audit found Group Instruction already fully
// wired for highlight/note via SelectionToolbar, and Evidence/Guidance
// gained their own QuestionAnnotationText regions — see
// QuestionAnnotationText.tsx's QuestionRegionDescriptor).
//
// Batch 9: Summary Completion (SUMMARY_TEXT_BEFORE/SUMMARY_BLANK_TEXT_AFTER)
// and Analysis/learningReview (QUESTION_ANALYSIS and its two array-item
// variants) are now recognized too. Any region kind still NOT listed below
// (Table/Flow-chart Completion cells, commonMistakeInsight — neither has a
// QuestionAnnotationText region at all, see the Batch 9 audit's Part F/G)
// falls through to null exactly as before — a selection landing on one
// simply produces no popover, the same silent-reject behavior as any other
// unsupported/cross-boundary selection.

// AnalysisField is imported (not re-declared) deliberately, unlike `lang`
// above — it is a 15-member closed union, and duplicating it by hand across
// this file, learning.types.ts, and QuestionAnnotationText.tsx would trade
// one real drift risk for the "mirror, don't import" precedent's stylistic
// benefit, which mattered there for a two-member union crossing a
// Practice/Exam-vs-Review feature boundary — not the case here.
import type { AnalysisField } from "../../types/learning.types";

export type QuestionSelectionBoundaryTarget =
  | { scope: "QUESTION_STEM"; questionId: number }
  | { scope: "ANSWER_OPTION"; questionId: number; optionKey: string }
  | { scope: "GROUP_OPTION"; groupId: string; optionKey: string }
  | { scope: "GROUP_INSTRUCTION"; groupId: string }
  | { scope: "QUESTION_EVIDENCE"; questionId: number }
  | { scope: "QUESTION_GUIDANCE"; groupId: string; lang: "en" | "vi" }
  | { scope: "SUMMARY_TEXT_BEFORE"; groupId: string }
  | { scope: "SUMMARY_BLANK_TEXT_AFTER"; questionId: number }
  | { scope: "QUESTION_ANALYSIS"; questionId: number; field: AnalysisField }
  | {
      scope: "QUESTION_ANALYSIS_OPTION_CHECK";
      questionId: number;
      optionKey: string;
      field: "whyTempting" | "whyNotBest";
    }
  | {
      scope: "QUESTION_ANALYSIS_KEYWORD_BRIDGE";
      questionId: number;
      itemKey: string;
      side: "questionSide" | "passageSide";
    };

export function resolveQuestionSelectionTarget(
  boundary: HTMLElement,
): QuestionSelectionBoundaryTarget | null {
  const regionKind = boundary.dataset.questionRegionKind;
  const questionIdRaw = boundary.dataset.questionId;
  const groupId = boundary.dataset.questionGroupId;
  const optionKey = boundary.dataset.questionOptionKey;
  const guidanceLang = boundary.dataset.questionGuidanceLang;
  const analysisField = boundary.dataset.questionAnalysisField as
    | AnalysisField
    | "whyTempting"
    | "whyNotBest"
    | undefined;
  const itemKey = boundary.dataset.questionItemKey;
  const bridgeSide = boundary.dataset.questionBridgeSide;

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

  if (regionKind === "instruction" && groupId) {
    return { scope: "GROUP_INSTRUCTION", groupId };
  }

  if (regionKind === "evidence" && questionIdRaw) {
    return { scope: "QUESTION_EVIDENCE", questionId: Number(questionIdRaw) };
  }

  if (
    regionKind === "guidance" &&
    groupId &&
    (guidanceLang === "en" || guidanceLang === "vi")
  ) {
    return { scope: "QUESTION_GUIDANCE", groupId, lang: guidanceLang };
  }

  if (regionKind === "summary-text-before" && groupId) {
    return { scope: "SUMMARY_TEXT_BEFORE", groupId };
  }

  if (regionKind === "summary-blank-text-after" && questionIdRaw) {
    return {
      scope: "SUMMARY_BLANK_TEXT_AFTER",
      questionId: Number(questionIdRaw),
    };
  }

  if (regionKind === "analysis" && questionIdRaw && analysisField) {
    return {
      scope: "QUESTION_ANALYSIS",
      questionId: Number(questionIdRaw),
      field: analysisField as AnalysisField,
    };
  }

  if (
    regionKind === "analysis-option-check" &&
    questionIdRaw &&
    optionKey &&
    (analysisField === "whyTempting" || analysisField === "whyNotBest")
  ) {
    return {
      scope: "QUESTION_ANALYSIS_OPTION_CHECK",
      questionId: Number(questionIdRaw),
      optionKey,
      field: analysisField,
    };
  }

  if (
    regionKind === "analysis-keyword-bridge" &&
    questionIdRaw &&
    itemKey &&
    (bridgeSide === "questionSide" || bridgeSide === "passageSide")
  ) {
    return {
      scope: "QUESTION_ANALYSIS_KEYWORD_BRIDGE",
      questionId: Number(questionIdRaw),
      itemKey,
      side: bridgeSide,
    };
  }

  return null;
}
