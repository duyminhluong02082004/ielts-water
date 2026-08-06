"use client";

import { PRACTICE_ASSIST_LOW_POINTS_THRESHOLD } from "../../lib/reading-exam/practiceAssistEconomy";
import styles from "../../styles/readingExam.module.css";

type PracticeAssistRailProps = {
  pointsRemaining: number;
  unlockedHintCount: number;
  hasAnyHintLocations: boolean;
  isAssistModeActive: boolean;
  onToggleAssistMode: () => void;
  onPauseAndStudy: () => void;
};

function getCreditLine(pointsRemaining: number) {
  return pointsRemaining > 0
    ? `✨ ${pointsRemaining} Assist Credits`
    : "No Assist Credits left";
}

function getUnlockedHintCountLine(unlockedHintCount: number) {
  return `${unlockedHintCount} hint${unlockedHintCount === 1 ? "" : "s"} unlocked`;
}

// Exact copy per the Phase 3 Assist Mode redesign's rail state table —
// one function per axis (toggle label / extra line) so each of the 8
// (assistMode × credits × unlocked) combinations stays easy to audit
// against that table instead of being buried in JSX conditionals.
function getExtraLines({
  isAssistModeActive,
  pointsRemaining,
  unlockedHintCount,
}: {
  isAssistModeActive: boolean;
  pointsRemaining: number;
  unlockedHintCount: number;
}): string[] {
  if (!isAssistModeActive) {
    return unlockedHintCount > 0
      ? [getUnlockedHintCountLine(unlockedHintCount)]
      : [];
  }

  if (pointsRemaining > 0) {
    return ["Select a hint in the passage to unlock it."];
  }

  return unlockedHintCount > 0
    ? ["Hint locations are shown.", "Unlocked hints remain available."]
    : ["Hint locations are shown."];
}

export function PracticeAssistRail({
  pointsRemaining,
  unlockedHintCount,
  hasAnyHintLocations,
  isAssistModeActive,
  onToggleAssistMode,
  onPauseAndStudy,
}: PracticeAssistRailProps) {
  const isLowOnPoints = pointsRemaining <= PRACTICE_ASSIST_LOW_POINTS_THRESHOLD;

  const extraLines = getExtraLines({
    isAssistModeActive,
    pointsRemaining,
    unlockedHintCount,
  });

  return (
    <div className={styles.practiceAssistRail}>
      <div className={styles.practiceAssistRailTopRow}>
        <span
          className={styles.practiceAssistPoints}
          title="Assist Credits remaining for this Practice attempt"
        >
          {getCreditLine(pointsRemaining)}
        </span>

        {hasAnyHintLocations ? (
          <button
            type="button"
            className={styles.assistModeToggle}
            onClick={onToggleAssistMode}
            aria-pressed={isAssistModeActive}
            title={
              isAssistModeActive
                ? "Hide where hints are available in the passage"
                : "Show where hints are available in the passage"
            }
          >
            {isAssistModeActive ? "Hide hint locations" : "Show hint locations"}
          </button>
        ) : null}

        <button
          type="button"
          className={`${styles.practiceAssistPauseLink} ${
            isLowOnPoints ? styles.practiceAssistPauseLinkLow : ""
          }`}
          onClick={onPauseAndStudy}
          title="Save this attempt and switch to Study Mode for this passage"
        >
          Need more support? Pause &amp; Study
        </button>
      </div>

      {extraLines.length > 0 ? (
        <div className={styles.practiceAssistExtraLines}>
          {extraLines.map((line) => (
            <span key={line} className={styles.practiceAssistExtraLine}>
              {line}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
