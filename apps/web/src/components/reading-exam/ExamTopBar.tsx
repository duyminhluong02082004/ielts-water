import type { ReactNode } from "react";
import { BrandHomeLink } from "../layout/BrandHomeLink";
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
  /** Returns to wherever the learner came from — one step back, not all the way home. */
  onGoBack?: () => void;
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

  if (attemptMode === "STUDY") return "Chế độ Học";
  if (attemptMode === "PRACTICE") return "Chế độ Luyện tập";

  return "Chế độ Thi";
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
  onGoBack,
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
          <p className={styles.kicker}>
            {onGoBack ? (
              <>
                <button
                  type="button"
                  className={styles.topbarBrandButton}
                  onClick={onGoBack}
                  title="Quay lại trang trước"
                >
                  ← Quay lại
                </button>{" "}
                ·{" "}
              </>
            ) : null}
            <BrandHomeLink
              className={styles.topbarBrandButton}
              onNavigate={
                onGoHome
                  ? (event) => {
                      event.preventDefault();
                      onGoHome();
                    }
                  : undefined
              }
            />{" "}
            · {modeLabel}
          </p>

          <h1 className={styles.title}>{title}</h1>

          <div className={styles.subtitle}>{subtitle}</div>
        </div>

        {rightSlot ? (
          <div className={styles.actions}>{rightSlot}</div>
        ) : (
          <div className={styles.actions}>
            <div className={styles.timerControlGroup}>
              <div
                id="exam-original-timer"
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
                    aria-label="Chọn thời lượng hẹn giờ"
                    title="Chọn thời lượng hẹn giờ"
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
              {submitted ? "Đã nộp" : "Nộp bài"}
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