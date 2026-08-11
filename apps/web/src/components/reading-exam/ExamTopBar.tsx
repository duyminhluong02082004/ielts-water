import type { ReactNode } from "react";
import styles from "../../styles/readingExam.module.css";

type TimerOption = {
  label: string;
  seconds: number;
};

type ExamTopBarMode = "STUDY" | "PRACTICE" | "EXAM";

type ExamTopBarProps = {
  title: string;
  subtitle: ReactNode;
  timerText: string;
  submitted: boolean;
  attemptMode: ExamTopBarMode;
  timerOptions?: readonly TimerOption[];
  selectedTimerDurationSeconds?: number;
  onTimerDurationChange?: (durationSeconds: number) => void;
  onSubmit: () => void;
  onReset: () => void;
  onGoHome?: () => void;
  rightSlot?: ReactNode;
};

function getModeLabel({
  submitted,
  attemptMode,
}: {
  submitted: boolean;
  attemptMode: ExamTopBarMode;
}) {
  if (submitted) return "Chế độ Xem lại";

  if (attemptMode === "STUDY") return "Chế độ Đọc sâu";
  if (attemptMode === "PRACTICE") return "Chế độ Luyện tập";

  return "Chế độ Thi tính giờ";
}

export function ExamTopBar({
  title,
  subtitle,
  timerText,
  submitted,
  attemptMode,
  timerOptions = [],
  selectedTimerDurationSeconds,
  onTimerDurationChange,
  onGoHome,
  onSubmit,
  onReset,
  rightSlot,
}: ExamTopBarProps) {
  const modeLabel = getModeLabel({ submitted, attemptMode });

  return (
    <header className={styles.topbar}>
      <div className={styles.topbarInner}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
            <button
              type="button"
              className={styles.topbarBrandButton}
              onClick={onGoHome}
              title="Quay lại danh sách bài học"
              style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
            >
              ← Quay lại danh sách
            </button>
            <span style={{ color: "#94a3b8" }}>·</span>
            <span className={styles.kicker}>IELTS Water · {modeLabel}</span>
          </div>

          <h1 className={styles.title}>{title}</h1>

          <div className={styles.subtitle}>{subtitle}</div>
        </div>

        {rightSlot ? (
          <div className={styles.actions}>{rightSlot}</div>
        ) : (
          <div className={styles.actions}>
            <div className={styles.timerControlGroup}>
              <div
                className={
                  submitted
                    ? `${styles.timer} ${styles.reviewTimer}`
                    : styles.timer
                }
              >
                {submitted ? "Đang xem lại" : timerText}
              </div>

              {!submitted &&
                timerOptions.length > 0 &&
                onTimerDurationChange && (
                  <select
                    className={styles.timerSelect}
                    value={selectedTimerDurationSeconds}
                    onChange={(event) =>
                      onTimerDurationChange(Number(event.target.value))
                    }
                    aria-label="Chọn thời gian làm bài"
                    title="Chọn thời gian làm bài"
                  >
                    {timerOptions.map((option) => (
                      <option key={option.seconds} value={option.seconds}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                )}
            </div>

            <button
              type="button"
              className={
                submitted
                  ? `${styles.button} ${styles.submit} ${styles.submitDone}`
                  : `${styles.button} ${styles.submit}`
              }
              onClick={onSubmit}
              disabled={submitted}
            >
              {submitted ? "Đã nộp bài" : "Nộp bài"}
            </button>

            <button
              type="button"
              className={`${styles.button} ${styles.reset}`}
              onClick={onReset}
            >
              Làm lại
            </button>
          </div>
        )}
      </div>
    </header>
  );
}