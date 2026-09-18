"use client";

import { useCallback, useMemo, useState } from "react";

import {
  addManualLexiconSelection,
  doesQuestionLexiconTargetMatch,
  listManualLexiconSelectionsByLesson,
  removeManualLexiconSelection,
  updateManualLexiconSelectionNote,
  type AddManualLexiconSelectionInput,
} from "../../storage/reading-study/manualLexiconStorage";
import {
  removeSavedLexiconItem,
  upsertSavedLexiconItem,
} from "../../storage/reading-study/vocabPackStorage";
import {
  isPassageManualLexiconSelection,
  isQuestionManualLexiconSelection,
  type ManualLexiconSelection,
  type QuestionLexiconTarget,
} from "../../types/readingStudy.types";
import {
  computePopoverPlacement,
  type PopoverAnchorRect,
  type PopoverPlacement,
} from "./popoverPlacement";

/**
 * RD-06: single source of truth for Manual Lexicon Selections on a
 * post-submit Reading Review surface (in-place post-submit on /exam and the
 * historical Attempt Review page). Called once by each page component and
 * threaded into both PassagePanel (renders the persistent inline
 * annotations + routes clicks back here) and ReviewVocabularySelection
 * (captures new selections) so the two siblings share one list and one
 * "which existing selection is open" state — they can't share it any other
 * way since neither is the other's parent.
 *
 * Reuses the exact canonical storage RD-02 already established
 * (manualLexiconStorage + vocabPackStorage's SavedLexiconItem) — no new
 * storage key, no Practice-specific Lexicon destination.
 */
export function useReviewManualLexiconSelections(lessonId: string) {
  const [selections, setSelections] = useState<ManualLexiconSelection[]>(() =>
    listManualLexiconSelectionsByLesson(lessonId),
  );
  const [viewingSelectionId, setViewingSelectionId] = useState<string | null>(
    null,
  );
  const [viewingPlacement, setViewingPlacement] =
    useState<PopoverPlacement | null>(null);

  const refresh = useCallback(() => {
    setSelections(listManualLexiconSelectionsByLesson(lessonId));
  }, [lessonId]);

  const viewingSelection = useMemo(
    () =>
      viewingSelectionId
        ? (selections.find((selection) => selection.id === viewingSelectionId) ??
          null)
        : null,
    [selections, viewingSelectionId],
  );

  const findExactMatch = useCallback(
    (paragraphId: string, start: number, end: number) =>
      selections.find(
        (selection) =>
          isPassageManualLexiconSelection(selection) &&
          selection.paragraphId === paragraphId &&
          selection.startOffset === start &&
          selection.endOffset === end,
      ),
    [selections],
  );

  // Batch 4: the question-side counterpart to findExactMatch above — same
  // "surface an existing entry instead of creating a duplicate" behavior,
  // keyed by semantic target + offset equality (doesQuestionLexiconTargetMatch)
  // rather than paragraphId + offsets, since question occurrences have no
  // paragraph. Deliberately never compares selectedText — see that
  // function's doc comment for why.
  const findExactQuestionMatch = useCallback(
    (target: QuestionLexiconTarget) =>
      selections.find(
        (selection) =>
          isQuestionManualLexiconSelection(selection) &&
          doesQuestionLexiconTargetMatch(selection.questionTarget, target),
      ),
    [selections],
  );

  // RD-09: the Sentence Help counterpart to findExactMatch/findExactQuestionMatch
  // above — a Sentence-Help-sourced save never carries startOffset/endOffset
  // (see PassageManualLexiconSelection's doc comment: a whole-sentence
  // selection has no sub-span to disambiguate, so offsets are deliberately
  // omitted rather than derived), so findExactMatch's offset-equality check
  // cannot identify one — two offset-less records would either always
  // "match" (undefined === undefined) or never match (if a sentinel like
  // NaN were used instead). paragraphId + sentenceId (the canonical
  // sentence-breakdown id) is the exact-occurrence identity for this source
  // instead — sentenceId is otherwise unused by any renderer, so this is
  // the one place its value is load-bearing.
  const findExactSentenceMatch = useCallback(
    (paragraphId: string, sentenceId: string) =>
      selections.find(
        (selection) =>
          isPassageManualLexiconSelection(selection) &&
          selection.paragraphId === paragraphId &&
          selection.sentenceId === sentenceId,
      ),
    [selections],
  );

  const openSelectionPopover = useCallback(
    (selection: ManualLexiconSelection, anchorRect: PopoverAnchorRect) => {
      setViewingSelectionId(selection.id);
      setViewingPlacement(computePopoverPlacement(anchorRect));
    },
    [],
  );

  const closeSelectionPopover = useCallback(() => {
    setViewingSelectionId(null);
    setViewingPlacement(null);
  }, []);

  const addSelection = useCallback(
    (input: AddManualLexiconSelectionInput) => {
      const selection = addManualLexiconSelection({ lessonId, ...input });

      upsertSavedLexiconItem({ entryId: selection.id, lessonId });
      refresh();

      return selection;
    },
    [lessonId, refresh],
  );

  const updateSelectionNote = useCallback(
    (selection: ManualLexiconSelection, note: string) => {
      updateManualLexiconSelectionNote(selection.id, note);
      refresh();
    },
    [refresh],
  );

  const deleteSelection = useCallback(
    (selection: ManualLexiconSelection) => {
      removeManualLexiconSelection(selection.id);
      removeSavedLexiconItem({ entryId: selection.id, lessonId: selection.lessonId });
      refresh();
      closeSelectionPopover();
    },
    [refresh, closeSelectionPopover],
  );

  return {
    selections,
    findExactMatch,
    findExactQuestionMatch,
    findExactSentenceMatch,
    viewingSelection,
    viewingPlacement,
    openSelectionPopover,
    closeSelectionPopover,
    addSelection,
    updateSelectionNote,
    deleteSelection,
  };
}

export type UseReviewManualLexiconSelectionsResult = ReturnType<
  typeof useReviewManualLexiconSelections
>;
