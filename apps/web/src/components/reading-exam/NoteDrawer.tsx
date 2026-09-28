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
          <p className={styles.noteDrawerKicker}>IELTS Water</p>
          <h2 className={styles.noteDrawerTitle}>Thêm / sửa ghi chú</h2>
        </div>

        <button
          type="button"
          className={styles.noteDrawerClose}
          onClick={onClose}
          aria-label="Đóng khung ghi chú"
        >
          ×
        </button>
      </div>

      <div className={styles.noteSelectedText}>
        <p className={styles.noteSelectedLabel}>Đoạn văn bản đã chọn</p>
        <p>{selectedText}</p>
      </div>

      <label className={styles.noteLabel}>
        Ghi chú của bạn
        <textarea
          ref={noteTextareaRef}
          className={styles.noteTextarea}
          value={noteValue}
          onChange={(event) => onNoteChange(event.target.value)}
          onKeyDown={handleNoteKeyDown}
          placeholder="Viết nhanh một ghi chú, bản dịch, từ khoá hoặc mẹo làm bài..."
        />
      </label>

      <p className={styles.noteKeyboardHint}>
        Nhấn <strong>Enter</strong> để lưu · Nhấn <strong>Esc</strong> để huỷ
      </p>

      <div className={styles.noteDrawerActions}>
        <button
          type="button"
          className={styles.noteSaveButton}
          onClick={onSave}
          disabled={!noteValue.trim()}
        >
          Lưu ghi chú
        </button>

        {canRemoveNote && (
          <button
            type="button"
            className={styles.noteRemoveButton}
            onClick={onRemoveNote}
          >
            Xoá ghi chú
          </button>
        )}

        <button
          type="button"
          className={styles.noteCancelButton}
          onClick={onClose}
        >
          Huỷ
        </button>
      </div>
    </aside>
  );
}