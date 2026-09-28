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
      aria-label="Đóng kết quả"
    >
      <div className={styles.scoreRevealCard}>
        <p className={styles.scoreRevealKicker}>IELTS Water</p>

        <div className={styles.scoreRevealBand}>
          {canShowBandEstimate ? displayedBand.toFixed(1) : `${displayedAccuracy}%`}
        </div>

        <p className={styles.scoreRevealLabel}>
          {canShowBandEstimate
            ? "Band Reading ước tính trên thang điểm 9"
            : "Độ chính xác luyện tập"}
        </p>

        <div className={styles.scoreRevealRaw}>
          {displayedCorrect}/{total} câu đúng
        </div>

        {!canShowBandEstimate && (
          <p className={styles.scoreRevealHint}>
            Band ước tính chỉ hiển thị cho bài thi Reading đầy đủ theo chuẩn IELTS.
          </p>
        )}

        <p className={styles.scoreRevealHint}>Chạm vào bất kỳ đâu để tiếp tục</p>
      </div>
    </button>
  );
}