"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";

import styles from "../../styles/readingStudy.module.css";

import type { QuestionSelectionBoundaryTarget } from "../../lib/reading-exam/questionSelectionBoundary";

// Fields every pending selection carries regardless of source — this
// component only ever reads these, never passage- or question-specific
// fields, so it needs no changes beyond this type widening (Batch 4).
type PendingManualSelectionCommon = {
  /** Unique per captured selection — used as the popover's React key so
   * its internal text/note state always resets for a fresh selection. */
  key: string;
  /** Anchored (viewport-fixed) position — ignored when isDocked is true. */
  top: number;
  left: number;
  /** Narrow/mobile viewport: render as a compact, bottom-centered dock
   * instead of anchored near the selection, so it can never overflow or
   * hide the note field on a small screen. */
  isDocked: boolean;
  selectedText: string;
  contextSentence: string;
  /** Character offsets of selectedText within the source region's plain
   * text, captured alongside the selection — passed straight through to
   * onAdd unedited, never re-derived from the (possibly hand-edited)
   * selectedText input. */
  startOffset: number;
  endOffset: number;
};

export type PendingManualSelection =
  | (PendingManualSelectionCommon & {
      source?: "PASSAGE";
      passageNumber: number;
      paragraphId: string;
      sentenceId?: string;
    })
  | (PendingManualSelectionCommon & {
      source: "QUESTION";
      questionTarget: QuestionSelectionBoundaryTarget;
    });

type PassageSelectionPopoverProps = {
  pending: PendingManualSelection;
  onAdd: (input: {
    selectedText: string;
    note: string;
    startOffset: number;
    endOffset: number;
  }) => void;
  onCancel: () => void;
};

/**
 * Small floating popover that appears near a raw text selection in the
 * Study Mode passage. Deliberately does not auto-translate or suggest a
 * meaning — the learner types their own note, nothing is fetched. A note
 * is required: a bare highlighted span with no meaning attached isn't yet
 * a useful vocabulary item, so Save stays disabled until one is typed —
 * and saving writes straight to My Lexicon, not just a holding pool.
 *
 * Clicking outside the popover autosaves with the current draft when it's
 * valid (matches common note-taking blur-to-save UX), and just discards
 * when the note is empty. Escape and the Cancel button always discard,
 * even if a note was typed — they're the explicit "don't save" paths.
 */
export function PassageSelectionPopover({
  pending,
  onAdd,
  onCancel,
}: PassageSelectionPopoverProps) {
  const [selectedText, setSelectedText] = useState(pending.selectedText);
  const [note, setNote] = useState("");
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Mirrors the live draft on every render so the outside-click listener
  // below (registered once, not re-subscribed per keystroke) always reads
  // the current values rather than a stale closure.
  const draftRef = useRef({ selectedText, note });
  draftRef.current = { selectedText, note };

  // Focus goes to the note/meaning field, not the selected-text field —
  // the learner most likely wants to type the meaning right away, and the
  // selected text is usually already correct. Remounts per selection
  // (parent keys this component on pending.key), so a plain mount-time
  // focus is enough — no need to re-focus on every prop change.
  useEffect(() => {
    noteInputRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  // Clicking outside the popover autosaves the current draft when valid,
  // otherwise discards — the popover's own live state decides this, since
  // it's the only place that has it (the parent only ever sees the
  // originally-captured selection, not this in-progress edit).
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;

      const draft = draftRef.current;
      const canSaveDraft = Boolean(draft.selectedText.trim()) && Boolean(draft.note.trim());

      if (canSaveDraft) {
        onAdd({
          selectedText: draft.selectedText.trim(),
          note: draft.note.trim(),
          startOffset: pending.startOffset,
          endOffset: pending.endOffset,
        });
      } else {
        onCancel();
      }
    }

    document.addEventListener("mousedown", handlePointerDown);

    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [onAdd, onCancel, pending.startOffset, pending.endOffset]);

  const canSave = Boolean(selectedText.trim()) && Boolean(note.trim());

  // Single source of truth for the save guard — both the button's
  // disabled state and the Enter-key path route through this, so a note
  // is required no matter which path triggers the save.
  function handleSaveClick() {
    if (!canSave) return;

    onAdd({
      selectedText: selectedText.trim(),
      note: note.trim(),
      startOffset: pending.startOffset,
      endOffset: pending.endOffset,
    });
  }

  function handleEnterSubmits(
    event: ReactKeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleSaveClick();
    }
  }

  return (
    <div
      ref={rootRef}
      className={`${styles.selectionPopover} ${
        pending.isDocked ? styles.selectionPopoverDocked : ""
      }`}
      style={pending.isDocked ? undefined : { top: pending.top, left: pending.left }}
      onClick={(event) => event.stopPropagation()}
      onMouseUp={(event) => event.stopPropagation()}
      role="dialog"
      aria-label="Save to My Lexicon"
    >
      <p className={styles.selectionPopoverKicker}>Save to My Lexicon</p>

      <input
        type="text"
        className={styles.selectionPopoverTextInput}
        value={selectedText}
        onChange={(event) => setSelectedText(event.target.value)}
        onKeyDown={handleEnterSubmits}
        aria-label="Selected text"
      />

      <p className={styles.selectionPopoverContextLabel}>Context sentence</p>
      <p className={styles.selectionPopoverContextText}>
        {pending.contextSentence}
      </p>

      <input
        ref={noteInputRef}
        type="text"
        className={styles.selectionPopoverNoteInput}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        onKeyDown={handleEnterSubmits}
        placeholder="Note or meaning..."
        aria-label="Note or meaning (required)"
      />

      <div className={styles.selectionPopoverActionRow}>
        <button
          type="button"
          className={styles.selectionPopoverCancelButton}
          onClick={onCancel}
        >
          Cancel
        </button>

        <button
          type="button"
          className={styles.selectionPopoverAddButton}
          onClick={handleSaveClick}
          disabled={!canSave}
        >
          Save to My Lexicon
        </button>
      </div>
    </div>
  );
}
