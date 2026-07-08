"use client";

import { useEffect, useState } from "react";
import {
  getReadingAccuracyPercent,
  getReadingBandEstimate,
  isFullReadingBandEligible,
} from "../../lib/reading-exam/scoring";
import styles from "../../styles/readingExam.module.css";

type ScoreRevealOverlayProps = {
  isOpen: boolean;
  correct: number;
  total: number;
  onClose: () => void;
};

export function ScoreRevealOverlay({
  isOpen,
  correct,
  total,
  onClose,
}: ScoreRevealOverlayProps) {
  const [displayedBand, setDisplayedBand] = useState(0);
  const [displayedCorrect, setDisplayedCorrect] = useState(0);
  const [displayedAccuracy, setDisplayedAccuracy] = useState(0);

  const canShowBandEstimate = isFullReadingBandEligible(total);

  useEffect(() => {
    if (!isOpen) return;

    const finalBand = getReadingBandEstimate(correct, total) ?? 0;
    const finalAccuracy = getReadingAccuracyPercent(correct, total);
    const duration = 1300;
    const startTime = performance.now();

    function animate(currentTime: number) {
      const progress = Math.min((currentTime - startTime) / duration, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);

      setDisplayedBand(Number((finalBand * easedProgress).toFixed(1)));
      setDisplayedCorrect(Math.round(correct * easedProgress));
      setDisplayedAccuracy(Math.round(finalAccuracy * easedProgress));

      if (progress < 1) {
        requestAnimationFrame(animate);
      }
    }

    requestAnimationFrame(animate);
  }, [isOpen, correct, total]);

  if (!isOpen) return null;

  return (
    <button
      type="button"
      className={styles.scoreRevealOverlay}
      onClick={onClose}
      aria-label="Close score reveal"
    >
      <div className={styles.scoreRevealCard}>
        <p className={styles.scoreRevealKicker}>IELTS Water Review</p>

        <div className={styles.scoreRevealBand}>
          {canShowBandEstimate ? displayedBand.toFixed(1) : `${displayedAccuracy}%`}
        </div>

        <p className={styles.scoreRevealLabel}>
          {canShowBandEstimate
            ? "Estimated IELTS Reading Band out of 9"
            : "Practice Accuracy"}
        </p>

        <div className={styles.scoreRevealRaw}>
          {displayedCorrect}/{total} correct
        </div>

        {!canShowBandEstimate && (
          <p className={styles.scoreRevealHint}>
            Band estimate is only shown for full IELTS-style Reading tests.
          </p>
        )}

        <p className={styles.scoreRevealHint}>Click anywhere to continue</p>
      </div>
    </button>
  );
}