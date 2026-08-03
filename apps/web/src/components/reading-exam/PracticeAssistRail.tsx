"use client";

import { PRACTICE_ASSIST_LOW_POINTS_THRESHOLD } from "../../lib/reading-exam/practiceAssistEconomy";
import styles from "../../styles/readingExam.module.css";

type PracticeAssistRailProps = {
  pointsRemaining: number;
  pointsBudget: number;
  onPauseAndStudy: () => void;
};

export function PracticeAssistRail({
  pointsRemaining,
  pointsBudget,
  onPauseAndStudy,
}: PracticeAssistRailProps) {
  const isLowOnPoints = pointsRemaining <= PRACTICE_ASSIST_LOW_POINTS_THRESHOLD;

  return (
    <div className={styles.practiceAssistRail}>
      <span
        className={styles.practiceAssistPoints}
        title="Hint points remaining for this Practice attempt"
      >
        ✨ {pointsRemaining}/{pointsBudget} hints left
      </span>

      <button
        type="button"
        className={`${styles.practiceAssistPauseLink} ${
          isLowOnPoints ? styles.practiceAssistPauseLinkLow : ""
        }`}
        onClick={onPauseAndStudy}
        title="Save this attempt and switch to Study Mode for this passage"
      >
        {isLowOnPoints
          ? "Out of hints — pause and study this passage"
          : "Feeling stuck? Pause this attempt and study the passage first."}
      </button>
    </div>
  );
}
