"use client";

import { useState } from "react";
import styles from "../../styles/readingExam.module.css";

// Question Language Help (V1) — one whole-unit affordance ("Hiểu nghĩa"),
// rendered next to a question stem, one answer option, or one shared
// group option. Two independent rendering modes, chosen entirely by the
// caller (never inferred here):
//
//   free — post-submit Review (immediate or historical). No cost, no
//   confirm step, no interaction with Practice Assist Credits at all.
//   "Revealed" is local component state only (useState), deliberately
//   never touching PracticeAssistUsage.revealedHintIds — Review
//   availability is a learning capability, not a rewrite of what the
//   learner actually spent during the attempt (see the V1 audit's
//   section 27).
//
//   paid — pre-submit Active Practice. Reveal is global, persisted, and
//   costed, mirroring Paragraph Gist / Sentence Help / Teacher Lexicon's
//   existing select → pending confirm → confirm flow exactly (same
//   hintConfirmPrompt/hintConfirmButton/hintCancelButton classes), just
//   for a smaller, more compact affordance.
export type QuestionLanguageHelpUnitPaidState = {
  cost: number;
  isRevealed: boolean;
  canAfford: boolean;
  isPending: boolean;
  onSelect: () => void;
  onConfirm: () => void;
  onCancel: () => void;
};

// RD-09: Review-only Save/Saved toggle, populated only alongside free
// (Review) rendering — never alongside `paid`, so Practice can never
// receive a save affordance regardless of what the caller passes.
export type QuestionLanguageHelpUnitSaveState = {
  isSaved: boolean;
  onToggleSave: () => void;
};

type QuestionLanguageHelpUnitProps = {
  meaningVi: string;
  paid?: QuestionLanguageHelpUnitPaidState;
  save?: QuestionLanguageHelpUnitSaveState;
};

function getCreditLabel(cost: number): string {
  if (cost === 0) return "Miễn phí";

  return `${cost} lượt trợ giúp`;
}

export function QuestionLanguageHelpUnit({
  meaningVi,
  paid,
  save,
}: QuestionLanguageHelpUnitProps) {
  const [isFreeOpen, setIsFreeOpen] = useState(false);

  if (!paid) {
    return (
      <span
        className={styles.questionLanguageHelp}
        data-annotation-ui="true"
      >
        <button
          type="button"
          className={styles.questionLanguageHelpTrigger}
          onClick={() => setIsFreeOpen((current) => !current)}
          aria-expanded={isFreeOpen}
        >
          {isFreeOpen ? "▲ Hiểu nghĩa" : "Hiểu nghĩa"}
        </button>

        {isFreeOpen && (
          <span className={styles.questionLanguageHelpMeaning}>
            {meaningVi}
          </span>
        )}

        {isFreeOpen && save ? (
          <button
            type="button"
            className={
              save.isSaved
                ? styles.hintSaveButtonActive
                : styles.hintSaveButton
            }
            onClick={save.onToggleSave}
            data-annotation-ui="true"
          >
            {save.isSaved
              ? "Đã lưu vào Từ vựng của tôi ✓"
              : "Lưu vào Từ vựng của tôi"}
          </button>
        ) : null}
      </span>
    );
  }

  if (paid.isRevealed) {
    return (
      <span
        className={styles.questionLanguageHelp}
        data-annotation-ui="true"
      >
        <span className={styles.questionLanguageHelpMeaning}>{meaningVi}</span>
      </span>
    );
  }

  return (
    <span className={styles.questionLanguageHelp} data-annotation-ui="true">
      <button
        type="button"
        className={styles.questionLanguageHelpTrigger}
        onClick={paid.onSelect}
        aria-expanded={paid.isPending}
        title={
          paid.canAfford
            ? `Mở khoá nghĩa tiếng Việt (tốn ${getCreditLabel(paid.cost)})`
            : "Không đủ lượt trợ giúp"
        }
      >
        Hiểu nghĩa · {getCreditLabel(paid.cost)}
      </button>

      {paid.isPending && (
        <span className={styles.hintConfirmPrompt} data-annotation-ui="true">
          <span className={styles.hintConfirmPromptText}>
            Hiểu nghĩa · {getCreditLabel(paid.cost)}
          </span>

          <span className={styles.hintConfirmActions}>
            <button
              type="button"
              className={styles.hintConfirmButton}
              onClick={paid.onConfirm}
              disabled={!paid.canAfford}
            >
              Mở khoá
            </button>

            <button
              type="button"
              className={styles.hintCancelButton}
              onClick={paid.onCancel}
            >
              Huỷ
            </button>
          </span>

          {!paid.canAfford && (
            <span className={styles.hintConfirmInsufficient}>
              Không đủ lượt trợ giúp.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
