"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";

import styles from "../../styles/readingStudy.module.css";

import { lookupOrTranslateEnglishText } from "../../lib/translation/dictionaryTranslator";

export type PendingManualSelection = {
  key: string;
  top: number;
  left: number;
  isDocked: boolean;
  selectedText: string;
  contextSentence: string;
  passageNumber: number;
  paragraphId: string;
  sentenceId?: string;
  startOffset: number;
  endOffset: number;
};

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

export function PassageSelectionPopover({
  pending,
  onAdd,
  onCancel,
}: PassageSelectionPopoverProps) {
  const [selectedText, setSelectedText] = useState(pending.selectedText);
  const [note, setNote] = useState("");
  const [isTranslating, setIsTranslating] = useState(false);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const draftRef = useRef({ selectedText, note });
  draftRef.current = { selectedText, note };

  // Focus note input
  useEffect(() => {
    noteInputRef.current?.focus();
  }, []);

  // Automatic translation lookup when popover opens
  useEffect(() => {
    let isSubscribed = true;
    if (!selectedText.trim()) return;

    setIsTranslating(true);
    lookupOrTranslateEnglishText(selectedText)
      .then((translation) => {
        if (!isSubscribed) return;
        if (translation && !draftRef.current.note.trim()) {
          setNote(translation);
        }
      })
      .finally(() => {
        if (isSubscribed) setIsTranslating(false);
      });

    return () => {
      isSubscribed = false;
    };
  }, [selectedText]);

  const handleManualTranslateClick = async () => {
    if (!selectedText.trim()) return;
    setIsTranslating(true);
    try {
      const translation = await lookupOrTranslateEnglishText(selectedText);
      if (translation) {
        setNote(translation);
      }
    } finally {
      setIsTranslating(false);
    }
  };

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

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
      aria-label="Lưu vào Sổ từ vựng"
    >
      <div className="flex items-center justify-between mb-2">
        <p className={styles.selectionPopoverKicker}>Lưu vào Sổ từ vựng</p>
        <button
          type="button"
          onClick={handleManualTranslateClick}
          className="text-xs font-bold text-cyan-700 hover:text-cyan-900 underline flex items-center gap-1"
          title="Tự động tra từ điển / dịch sang Tiếng Việt"
        >
          {isTranslating ? "⏳ Đang dịch..." : "✨ Tự động dịch nghĩa"}
        </button>
      </div>

      <input
        type="text"
        className={styles.selectionPopoverTextInput}
        value={selectedText}
        onChange={(event) => setSelectedText(event.target.value)}
        onKeyDown={handleEnterSubmits}
        aria-label="Cụm từ đã bôi đen"
      />

      <p className={styles.selectionPopoverContextLabel}>Ngữ cảnh câu</p>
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
        placeholder={isTranslating ? "⏳ Đang tự động dịch nghĩa..." : "Ghi chú hoặc nghĩa tiếng Việt..."}
        aria-label="Ghi chú hoặc nghĩa từ (bắt buộc)"
      />

      <div className={styles.selectionPopoverActionRow}>
        <button
          type="button"
          className={styles.selectionPopoverCancelButton}
          onClick={onCancel}
        >
          Hủy
        </button>

        <button
          type="button"
          className={styles.selectionPopoverAddButton}
          onClick={handleSaveClick}
          disabled={!canSave}
        >
          Lưu vào Sổ từ vựng
        </button>
      </div>
    </div>
  );
}
