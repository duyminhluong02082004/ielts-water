"use client";

import styles from "../../styles/readingExam.module.css";
import type { TeacherLexiconHint } from "../../lib/reading-exam/practiceAssistEconomy";

// RD-21A: a small, Practice-specific presentation component only — it owns
// no economy/storage logic of its own. `hint` is the SAME TeacherLexiconHint
// object ReadingExamPage already computes for the passage's decorated
// spans (cost/isRevealed/canAfford/isSavedToMyLexicon all come from there);
// `onReveal` is the existing handleConfirmTeacherLexiconHint (the real,
// idempotent credit spend) and `onToggleSave` is the existing canonical
// Teacher-Lexicon save path — neither is duplicated here.
//
// `hint === null` means the selection was vocabulary-sized (see the
// eligibility check in ReadingExamPage) but resolved to no authored Teacher
// Lexicon entry — an honest "no match" state, never a fabricated meaning
// and never a call to any translation service. Quick Translate is RD-22.
type PracticeVocabularyAssistProps = {
  position: { top: number; left: number };
  hint: TeacherLexiconHint | null;
  onReveal: (hintId: string) => void;
  onToggleSave: (hint: TeacherLexiconHint) => void;
  onClose: () => void;
};

export function PracticeVocabularyAssist({
  position,
  hint,
  onReveal,
  onToggleSave,
  onClose,
}: PracticeVocabularyAssistProps) {
  return (
    <div
      className={styles.practiceVocabAssist}
      style={{ top: position.top, left: position.left }}
      onMouseDown={(event) => event.preventDefault()}
      role="dialog"
      aria-label="Vocabulary assistance"
    >
      <button
        type="button"
        className={styles.practiceVocabAssistClose}
        onClick={onClose}
        aria-label="Close vocabulary assistance"
      >
        ×
      </button>

      {hint ? (
        hint.isRevealed ? (
          <div className={styles.practiceVocabAssistBody}>
            <p className={styles.practiceVocabAssistMeaning}>
              {hint.simpleMeaningEn}
            </p>
            <p className={styles.practiceVocabAssistMeaningVi}>
              {hint.meaningVi}
            </p>
            <button
              type="button"
              className={
                hint.isSavedToMyLexicon
                  ? styles.hintSaveButtonActive
                  : styles.hintSaveButton
              }
              onClick={() => onToggleSave(hint)}
            >
              {hint.isSavedToMyLexicon
                ? "Saved to My Lexicon ✓"
                : "Save to My Lexicon"}
            </button>
          </div>
        ) : (
          <div className={styles.practiceVocabAssistBody}>
            <p className={styles.practiceVocabAssistPrompt}>
              Teacher Lexicon entry available for this selection.
            </p>
            <button
              type="button"
              className={styles.practiceVocabAssistRevealButton}
              disabled={!hint.canAfford}
              onClick={() => onReveal(hint.id)}
            >
              Reveal meaning · {hint.cost} credit{hint.cost === 1 ? "" : "s"}
            </button>
            {!hint.canAfford ? (
              <p className={styles.practiceVocabAssistLowCredit}>
                Not enough Assist credits remaining.
              </p>
            ) : null}
          </div>
        )
      ) : (
        <p className={styles.practiceVocabAssistNoMatch}>
          No Teacher Lexicon entry for this selection.
        </p>
      )}
    </div>
  );
}
