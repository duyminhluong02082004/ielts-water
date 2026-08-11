import { useEffect, useRef, useState } from "react";
import styles from "../../styles/readingExam.module.css";
import { lookupOrTranslateEnglishText } from "../../lib/translation/dictionaryTranslator";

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
  const [isTranslating, setIsTranslating] = useState(false);

  // Auto-focus and auto-translate lookup when drawer opens
  useEffect(() => {
    if (!isOpen) return;

    const timeoutId = window.setTimeout(() => {
      noteTextareaRef.current?.focus();
    }, 80);

    let isSubscribed = true;
    if (selectedText.trim() && !noteValue.trim()) {
      setIsTranslating(true);
      lookupOrTranslateEnglishText(selectedText)
        .then((translation) => {
          if (!isSubscribed) return;
          if (translation && !noteValue.trim()) {
            onNoteChange(translation);
          }
        })
        .finally(() => {
          if (isSubscribed) setIsTranslating(false);
        });
    }

    return () => {
      isSubscribed = false;
      window.clearTimeout(timeoutId);
    };
  }, [isOpen, selectedText]);

  const handleTranslateClick = async () => {
    if (!selectedText.trim()) return;
    setIsTranslating(true);
    try {
      const translation = await lookupOrTranslateEnglishText(selectedText);
      if (translation) {
        onNoteChange(translation);
      }
    } finally {
      setIsTranslating(false);
    }
  };

  function handleNoteKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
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
          <p className={styles.noteDrawerKicker}>IELTS WATER · GHI CHÚ BÀI ĐỌC</p>
          <h2 className={styles.noteDrawerTitle}>Tạo Ghi Chú &amp; Dịch Từ Vựng</h2>
        </div>

        <button
          type="button"
          className={styles.noteDrawerClose}
          onClick={onClose}
          aria-label="Đóng bảng ghi chú"
        >
          ×
        </button>
      </div>

      <div className={styles.noteSelectedText}>
        <div className="flex items-center justify-between mb-1">
          <p className={styles.noteSelectedLabel}>Cụm từ đã bôi đen</p>
          <button
            type="button"
            onClick={handleTranslateClick}
            className="text-xs font-bold text-cyan-600 hover:text-cyan-800 underline"
            title="Tự động tra từ điển / dịch nghĩa sang Tiếng Việt"
          >
            {isTranslating ? "⏳ Đang dịch..." : "✨ Tự động dịch nghĩa"}
          </button>
        </div>
        <p className="font-bold text-slate-800">{selectedText}</p>
      </div>

      <label className={styles.noteLabel}>
        Ghi chú / Nghĩa Tiếng Việt
        <textarea
          ref={noteTextareaRef}
          className={styles.noteTextarea}
          value={noteValue}
          onChange={(event) => onNoteChange(event.target.value)}
          onKeyDown={handleNoteKeyDown}
          placeholder={
            isTranslating
              ? "⏳ Đang tự động dịch nghĩa Tiếng Việt..."
              : "Nhập ghi chú, chiến lược làm bài hoặc nghĩa từ vựng..."
          }
        />
      </label>

      <p className={styles.noteKeyboardHint}>
        Nhấn <strong>Enter</strong> để lưu vào Kho từ vựng · Nhấn <strong>Esc</strong> để hủy
      </p>

      <div className={styles.noteDrawerActions}>
        <button
          type="button"
          className={styles.noteSaveButton}
          onClick={onSave}
          disabled={!noteValue.trim()}
        >
          Lưu vào Kho từ vựng
        </button>

        {canRemoveNote && (
          <button
            type="button"
            className={styles.noteRemoveButton}
            onClick={onRemoveNote}
          >
            Xóa ghi chú
          </button>
        )}

        <button
          type="button"
          className={styles.noteCancelButton}
          onClick={onClose}
        >
          Hủy
        </button>
      </div>
    </aside>
  );
}