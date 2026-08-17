"use client";

import styles from "../../styles/readingExam.module.css";

// Question Language Help (V1) — the bundle action for one pool (a
// group's shared option list, or one Multiple Choice question's
// stem+options). Paid-mode only: post-submit Review never shows this —
// every individual unit's own free trigger already covers "open this
// meaning" with nothing left to bundle-discount once there's no cost.
export type QuestionLanguageHelpBundleTriggerProps = {
  remainingCost: number;
  hasAnyRevealed: boolean;
  isFullyRevealed: boolean;
  canAfford: boolean;
  isPending: boolean;
  onSelect: () => void;
  onConfirm: () => void;
  onCancel: () => void;
};

function getBundleLabel(remainingCost: number, hasAnyRevealed: boolean): string {
  const creditLabel =
    remainingCost === 0 ? "Free" : `${remainingCost} credit${remainingCost === 1 ? "" : "s"}`;

  return hasAnyRevealed ? `Hiểu phần còn lại · ${creditLabel}` : `Hiểu tất cả · ${creditLabel}`;
}

export function QuestionLanguageHelpBundleTrigger({
  remainingCost,
  hasAnyRevealed,
  isFullyRevealed,
  canAfford,
  isPending,
  onSelect,
  onConfirm,
  onCancel,
}: QuestionLanguageHelpBundleTriggerProps) {
  // Nothing left to bundle once every member is already revealed — each
  // one already shows its own meaning inline.
  if (isFullyRevealed) return null;

  const label = getBundleLabel(remainingCost, hasAnyRevealed);

  return (
    <div className={styles.questionLanguageHelpBundle} data-annotation-ui="true">
      <button
        type="button"
        className={styles.questionLanguageHelpBundleTrigger}
        onClick={onSelect}
        title={
          remainingCost === 0
            ? "Reveal the remaining meanings — free"
            : canAfford
              ? `Unlock the remaining meanings (costs ${remainingCost} credit${remainingCost === 1 ? "" : "s"})`
              : "Not enough Assist Credits"
        }
      >
        {label}
      </button>

      {isPending && (
        <div className={styles.hintConfirmPrompt} data-annotation-ui="true">
          <p className={styles.hintConfirmPromptText}>{label}</p>

          <div className={styles.hintConfirmActions}>
            <button
              type="button"
              className={styles.hintConfirmButton}
              onClick={onConfirm}
              disabled={!canAfford}
            >
              Unlock
            </button>

            <button type="button" className={styles.hintCancelButton} onClick={onCancel}>
              Cancel
            </button>
          </div>

          {!canAfford && (
            <p className={styles.hintConfirmInsufficient}>Not enough Assist Credits.</p>
          )}
        </div>
      )}
    </div>
  );
}
