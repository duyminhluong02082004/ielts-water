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
    ? `✨ ${pointsRemaining} Điểm trợ giúp`
    : "Hết điểm trợ giúp";
}

function getUnlockedHintCountLine(unlockedHintCount: number) {
  return `Đã mở ${unlockedHintCount} gợi ý`;
}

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
    return ["Nhấp vào vị trí gợi ý trong bài đọc để mở khóa."];
  }

  return unlockedHintCount > 0
    ? ["Đang hiện vị trí gợi ý.", "Các gợi ý đã mở khóa vẫn khả dụng."]
    : ["Đang hiện vị trí gợi ý."];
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
          title="Số điểm trợ giúp còn lại cho bài Luyện tập này"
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
                ? "Ẩn các vị trí gợi ý trong bài đọc"
                : "Hiện các vị trí gợi ý trong bài đọc"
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
          title="Lưu bản nháp này và chuyển sang Chế độ Đọc sâu"
        >
          Cần học thêm? Tạm dừng &amp; Đọc sâu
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
