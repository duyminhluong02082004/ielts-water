"use client";

import { useEffect, useRef, useState } from "react";

import styles from "../../styles/readingStudy.module.css";

const MAX_DOCK_BADGE_COUNT = 9;

type StudyVocabularyDockProps = {
  /** Unsaved looked-up words + legacy-unsaved manual selections — the
   * same count getLessonVocabSaveState() already computes for the exit
   * prompt, reused here rather than invented fresh. */
  pendingCount: number;
  /** Opens the Lexicon modal on whatever tab was last active, or Teacher
   * Lexicon if it's never been opened this session. My Lexicon already
   * has its own dedicated tab (with an empty state that itself points
   * back at Teacher Lexicon / Looked-up Words / Manual Selections), so a
   * separate "Review My Lexicon" action would just be a second way to do
   * the same thing this one already does. */
  onOpenVocabulary: () => void;
  onSaveVocabulary: () => void;
  canSaveVocabulary: boolean;
};

/**
 * Bottom-right floating entry point into the Lexicon system — supplements
 * (doesn't replace) the top-bar "Lexicon · N" trigger, which isn't
 * visually strong enough to be reliably discovered. Deliberately a plain
 * "Aa" glyph, never a chat-bubble icon — this app has no AI chat feature
 * and shouldn't look like it does.
 */
export function StudyVocabularyDock({
  pendingCount,
  onOpenVocabulary,
  onSaveVocabulary,
  canSaveVocabulary,
}: StudyVocabularyDockProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const dockRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMenuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsMenuOpen(false);
    }

    function handlePointerDown(event: MouseEvent) {
      if (dockRef.current?.contains(event.target as Node)) return;

      setIsMenuOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [isMenuOpen]);

  function handleMenuAction(action: () => void) {
    action();
    setIsMenuOpen(false);
  }

  // With nothing pending to save, "Open Vocabulary" is the only
  // meaningful action — a one-item menu just adds an extra click, so the
  // main button opens the Lexicon modal directly instead. The menu only
  // exists when there's a real second option (Save vocabulary) to choose
  // between.
  function handleMainButtonClick() {
    if (!canSaveVocabulary) {
      onOpenVocabulary();
      return;
    }

    setIsMenuOpen((open) => !open);
  }

  return (
    <div className={styles.studyVocabularyDock} ref={dockRef}>
      {isMenuOpen ? (
        <div className={styles.studyVocabularyDockMenu} role="menu">
          <button
            type="button"
            className={styles.studyVocabularyDockMenuItem}
            role="menuitem"
            onClick={() => handleMenuAction(onOpenVocabulary)}
          >
            Mở Kho Từ Vựng
          </button>

          {canSaveVocabulary ? (
            <button
              type="button"
              className={styles.studyVocabularyDockMenuItem}
              role="menuitem"
              onClick={() => handleMenuAction(onSaveVocabulary)}
            >
              Lưu Từ Vựng ({pendingCount})
            </button>
          ) : null}
        </div>
      ) : null}

      <button
        type="button"
        className={styles.studyVocabularyDockButton}
        onClick={handleMainButtonClick}
        aria-haspopup={canSaveVocabulary ? "menu" : undefined}
        aria-expanded={canSaveVocabulary ? isMenuOpen : undefined}
        aria-label="Vocabulary"
        title="Vocabulary"
      >
        <span className={styles.studyVocabularyDockGlyph} aria-hidden="true">
          Aa
        </span>

        <span className={styles.studyVocabularyDockLabel}>Vocabulary</span>

        {pendingCount > 0 ? (
          <span className={styles.studyVocabularyDockBadge}>
            {pendingCount > MAX_DOCK_BADGE_COUNT
              ? `${MAX_DOCK_BADGE_COUNT}+`
              : pendingCount}
          </span>
        ) : null}
      </button>
    </div>
  );
}
