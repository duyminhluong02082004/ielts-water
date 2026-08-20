"use client";

import { useCallback, useMemo, useState } from "react";

import {
  addManualLexiconSelection,
  listManualLexiconSelectionsByLesson,
  removeManualLexiconSelection,
  updateManualLexiconSelectionNote,
} from "../../storage/reading-study/manualLexiconStorage";
import {
  removeSavedLexiconItem,
  upsertSavedLexiconItem,
} from "../../storage/reading-study/vocabPackStorage";
import type { ManualLexiconSelection } from "../../types/readingStudy.types";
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
          selection.paragraphId === paragraphId &&
          selection.startOffset === start &&
          selection.endOffset === end,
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
    (input: {
      passageNumber: number;
      paragraphId: string;
      sentenceId?: string;
      selectedText: string;
      contextSentence: string;
      note: string;
      startOffset: number;
      endOffset: number;
    }) => {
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
      removeSavedLexiconItem(selection.id);
      refresh();
      closeSelectionPopover();
    },
    [refresh, closeSelectionPopover],
  );

  return {
    selections,
    findExactMatch,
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
