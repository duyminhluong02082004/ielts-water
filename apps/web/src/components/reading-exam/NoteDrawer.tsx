import { useEffect, useRef } from "react";
import styles from "../../styles/readingExam.module.css";

type NoteDrawerProps = {
  isOpen: boolean;
  selectedText: string;
  noteValue: string;
  canRemoveNote: boolean;
  onNoteChange: (value: string) => void;
  onSave: () => void;
  onRemoveNote: () => void;
  onClose: () => void;
};

export function NoteDrawer({
  isOpen,
  selectedText,
  noteValue,
  canRemoveNote,
  onNoteChange,
  onSave,
  onRemoveNote,
  onClose,
}: NoteDrawerProps) {
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const timeoutId = window.setTimeout(() => {
      noteTextareaRef.current?.focus();
      noteTextareaRef.current?.setSelectionRange(
        noteTextareaRef.current.value.length,
        noteTextareaRef.current.value.length,
      );
    }, 80);

    return () => window.clearTimeout(timeoutId);
  }, [isOpen]);

  function handleNoteKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter") {
      event.preventDefault();

      if (noteValue.trim()) {
        onSave();
      }
    }

    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  }

  if (!isOpen) return null;

  return (
    <aside className={styles.noteDrawer}>
      <div className={styles.noteDrawerHeader}>
        <div>
          <p className={styles.noteDrawerKicker}>IELTS Water Note</p>
          <h2 className={styles.noteDrawerTitle}>Add / edit note</h2>
        </div>

        <button
          type="button"
          className={styles.noteDrawerClose}
          onClick={onClose}
          aria-label="Close note drawer"
        >
          ×
        </button>
      </div>

      <div className={styles.noteSelectedText}>
        <p className={styles.noteSelectedLabel}>Selected text</p>
        <p>{selectedText}</p>
      </div>

      <label className={styles.noteLabel}>
        Your note
        <textarea
          ref={noteTextareaRef}
          className={styles.noteTextarea}
          value={noteValue}
          onChange={(event) => onNoteChange(event.target.value)}
          onKeyDown={handleNoteKeyDown}
          placeholder="Write a quick note, translation, keyword, or exam strategy..."
        />
      </label>

      <p className={styles.noteKeyboardHint}>
        Press <strong>Enter</strong> to save · Press <strong>Esc</strong> to cancel
      </p>

      <div className={styles.noteDrawerActions}>
        <button
          type="button"
          className={styles.noteSaveButton}
          onClick={onSave}
          disabled={!noteValue.trim()}
        >
          Save note
        </button>

        {canRemoveNote && (
          <button
            type="button"
            className={styles.noteRemoveButton}
            onClick={onRemoveNote}
          >
            Remove note
          </button>
        )}

        <button
          type="button"
          className={styles.noteCancelButton}
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </aside>
  );
}