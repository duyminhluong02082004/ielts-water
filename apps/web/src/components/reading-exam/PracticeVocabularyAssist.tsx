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
// Lexicon entry — RD-22B's Quick Translate fallback renders here instead of
// the old static "no match" text (still the fallback when `quickTranslate`
// isn't supplied, e.g. Assist Mode gating that predates a selection).
export type QuickTranslateViewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | { status: "success"; translatedText: string };

export type QuickTranslateViewModel = {
  state: QuickTranslateViewState;
  cost: number;
  canAfford: boolean;
  isSaved: boolean;
  onReveal: () => void;
  onRetry: () => void;
  onSave: () => void;
};

type PracticeVocabularyAssistProps = {
  position: { top: number; left: number };
  hint: TeacherLexiconHint | null;
  onReveal: (hintId: string) => void;
  onToggleSave: (hint: TeacherLexiconHint) => void;
  onClose: () => void;
  // RD-22B — only meaningful (and only ever passed) when hint === null.
  quickTranslate?: QuickTranslateViewModel;
};

export function PracticeVocabularyAssist({
  position,
  hint,
  onReveal,
  onToggleSave,
  onClose,
  quickTranslate,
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
      ) : quickTranslate ? (
        <div className={styles.practiceVocabAssistBody}>
          {quickTranslate.state.status === "success" ? (
            <>
              <p className={styles.practiceVocabAssistPrompt}>Dịch nhanh</p>
              <p className={styles.practiceVocabAssistMeaningVi}>
                {quickTranslate.state.translatedText}
              </p>
              <button
                type="button"
                className={
                  quickTranslate.isSaved
                    ? styles.hintSaveButtonActive
                    : styles.hintSaveButton
                }
                disabled={quickTranslate.isSaved}
                onClick={quickTranslate.onSave}
              >
                {quickTranslate.isSaved
                  ? "Saved to My Lexicon ✓"
                  : "Save to My Lexicon"}
              </button>
            </>
          ) : quickTranslate.state.status === "error" ? (
            <>
              <p className={styles.practiceVocabAssistLowCredit}>
                Không thể dịch lúc này.
              </p>
              <button
                type="button"
                className={styles.practiceVocabAssistRevealButton}
                onClick={quickTranslate.onRetry}
              >
                Thử lại
              </button>
            </>
          ) : (
            <>
              <p className={styles.practiceVocabAssistNoMatch}>
                No Teacher Lexicon entry for this selection.
              </p>
              <button
                type="button"
                className={styles.practiceVocabAssistRevealButton}
                disabled={
                  !quickTranslate.canAfford ||
                  quickTranslate.state.status === "loading"
                }
                onClick={quickTranslate.onReveal}
              >
                {quickTranslate.state.status === "loading"
                  ? "Đang dịch…"
                  : `Dịch nhanh · ${quickTranslate.cost} credit${
                      quickTranslate.cost === 1 ? "" : "s"
                    }`}
              </button>
              {!quickTranslate.canAfford ? (
                <p className={styles.practiceVocabAssistLowCredit}>
                  Not enough Assist credits remaining.
                </p>
              ) : null}
            </>
          )}
        </div>
      ) : (
        <p className={styles.practiceVocabAssistNoMatch}>
          No Teacher Lexicon entry for this selection.
        </p>
      )}
    </div>
  );
}
