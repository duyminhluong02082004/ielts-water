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
    ? `✨ ${pointsRemaining} lượt trợ giúp`
    : "Đã hết lượt trợ giúp";
}

function getUnlockedHintCountLine(unlockedHintCount: number) {
  return `Đã mở khoá ${unlockedHintCount} gợi ý`;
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
    return ["Chọn một gợi ý trong bài đọc để mở khoá."];
  }

  return unlockedHintCount > 0
    ? ["Vị trí gợi ý đang được hiển thị.", "Các gợi ý đã mở khoá vẫn có thể xem lại."]
    : ["Vị trí gợi ý đang được hiển thị."];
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
          title="Số lượt trợ giúp còn lại cho lượt Luyện tập này"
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
                ? "Ẩn vị trí các gợi ý có trong bài đọc"
                : "Hiện vị trí các gợi ý có trong bài đọc"
            }
          >
            {isAssistModeActive ? "Ẩn vị trí gợi ý" : "Hiện vị trí gợi ý"}
          </button>
        ) : null}

        <button
          type="button"
          className={`${styles.practiceAssistPauseLink} ${
            isLowOnPoints ? styles.practiceAssistPauseLinkLow : ""
          }`}
          onClick={onPauseAndStudy}
          title="Lưu lượt làm này và chuyển sang Chế độ Học cho bài đọc này"
        >
          Cần thêm hỗ trợ? Tạm dừng &amp; Học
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
