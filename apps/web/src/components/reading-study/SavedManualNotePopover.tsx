"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";

import type { ManualLexiconSelection } from "../../types/readingStudy.types";

import styles from "../../styles/readingStudy.module.css";

export type PendingManualNotePopover = {
  selection: ManualLexiconSelection;
  top: number;
  left: number;
  isDocked: boolean;
};

type SavedManualNotePopoverProps = {
  pending: PendingManualNotePopover;
  onUpdateNote: (selection: ManualLexiconSelection, note: string) => void;
  onDelete: (selection: ManualLexiconSelection) => void;
  onClose: () => void;
};

/**
 * Small floating popover for an EXISTING, already-saved manual selection —
 * opened by clicking its note marker in the passage. Deliberately separate
 * from PassageSelectionPopover (the new-selection flow): different fields,
 * different policy. The selected phrase is always read-only here — no
 * post-save phrase editing, per policy; only the note/meaning can change.
 * Delete cascades exactly like the Manual Selections tab's Delete action.
 */
export function SavedManualNotePopover({
  pending,
  onUpdateNote,
  onDelete,
  onClose,
}: SavedManualNotePopoverProps) {
  const { selection } = pending;
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [draftNote, setDraftNote] = useState(selection.note ?? "");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isEditingNote) noteInputRef.current?.focus();
  }, [isEditingNote]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;

      // Escape only cancels an in-progress note edit, if one is happening
      // — otherwise it closes the whole popover, matching PassageSelectionPopover.
      if (isEditingNote) {
        setIsEditingNote(false);
      } else {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isEditingNote, onClose]);

  // Plain click-away close — no autosave here, unlike the new-selection
  // popover. Edits only ever commit via an explicit "Save note" click/Enter.
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;

      onClose();
    }

    document.addEventListener("mousedown", handlePointerDown);

    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [onClose]);

  function handleStartEditingNote() {
    setDraftNote(selection.note ?? "");
    setIsEditingNote(true);
  }

  function handleSaveNoteClick() {
    const trimmedNote = draftNote.trim();

    if (!trimmedNote) return;

    onUpdateNote(selection, trimmedNote);
    setIsEditingNote(false);
  }

  function handleNoteEditKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleSaveNoteClick();
    } else if (event.key === "Escape") {
      event.preventDefault();
      // Stop this from also reaching the window-level Escape handler
      // above, which would otherwise additionally close the whole popover.
      event.stopPropagation();
      setIsEditingNote(false);
    }
  }

  function handleDeleteClick() {
    const confirmed = window.confirm(
      `Delete "${selection.selectedText}" from Manual Selections? This cannot be undone.`,
    );

    if (confirmed) onDelete(selection);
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
      aria-label="Manual selection note"
    >
      <p className={styles.selectionPopoverKicker}>{selection.selectedText}</p>

      <p className={styles.selectionPopoverContextLabel}>Context sentence</p>
      <p className={styles.selectionPopoverContextText}>
        {selection.contextSentence}
      </p>

      {!isEditingNote ? (
        <>
          <p className={styles.selectionPopoverContextLabel}>Note</p>
          <p className={styles.selectionPopoverContextText}>
            {selection.note || "No note yet"}
          </p>
        </>
      ) : (
        <div className={styles.manualSelectionNoteEditRow}>
          <input
            ref={noteInputRef}
            type="text"
            className={styles.manualSelectionNoteEditInput}
            value={draftNote}
            onChange={(event) => setDraftNote(event.target.value)}
            onKeyDown={handleNoteEditKeyDown}
            aria-label="Edit note or meaning"
          />

          <button
            type="button"
            className={styles.manualSelectionSaveNoteButton}
            onClick={handleSaveNoteClick}
            disabled={!draftNote.trim()}
          >
            Save note
          </button>

          <button
            type="button"
            className={styles.manualSelectionCancelNoteButton}
            onClick={() => setIsEditingNote(false)}
          >
            Cancel
          </button>
        </div>
      )}

      <div className={styles.manualSelectionActionRow}>
        {!isEditingNote ? (
          <button
            type="button"
            className={styles.manualSelectionEditNoteButton}
            onClick={handleStartEditingNote}
          >
            Edit note
          </button>
        ) : null}

        <button
          type="button"
          className={styles.manualSelectionDeleteButton}
          onClick={handleDeleteClick}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
