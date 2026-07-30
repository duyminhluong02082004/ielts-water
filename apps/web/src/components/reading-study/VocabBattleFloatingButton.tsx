"use client";

import styles from "../../styles/readingStudy.module.css";

type VocabBattleFloatingButtonProps = {
  /** Hidden entirely below the quiz's own minimum, rather than shown
   * disabled — a floating icon with no room to explain "why disabled"
   * would just be a nag while the learner hasn't saved enough words yet. */
  isVisible: boolean;
  /** True once a quiz session has been completed this page session and no
   * further words have been saved since — dims the button so a learner
   * who just finished isn't kept chasing the same prompt. */
  isDimmed: boolean;
  onOpen: () => void;
};

/**
 * Floating entry point into the current lesson's My Lexicon Battle quiz —
 * fights the whole lesson's saved My Lexicon, not just the passage on
 * screen — stacked above the Vocabulary dock (bottom-right). Deliberately
 * its own small button, not a menu item inside StudyVocabularyDock — a
 * different, energetic identity (fiery gradient, sword glyph) rather than
 * another option in that dock's quiet utility menu.
 */
export function VocabBattleFloatingButton({
  isVisible,
  isDimmed,
  onOpen,
}: VocabBattleFloatingButtonProps) {
  if (!isVisible) return null;

  return (
    <button
      type="button"
      className={`${styles.vocabBattleFloatingButton} ${
        isDimmed ? styles.vocabBattleFloatingButtonDimmed : ""
      }`}
      onClick={onOpen}
      aria-label="Battle your saved vocabulary"
      title="Battle your saved vocabulary"
    >
      <span className={styles.vocabBattleFloatingButtonGlyph} aria-hidden="true">
        ⚔
      </span>

      <span className={styles.vocabBattleFloatingButtonLabel}>Battle</span>
    </button>
  );
}
