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
  if (submitted) return "Review Mode";

  if (attemptMode === "STUDY") return "Study Mode";
  if (attemptMode === "PRACTICE") return "Practice Mode";

  return "Exam Mode";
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
          <p className={styles.kicker}>
            <button
              type="button"
              className={styles.topbarBrandButton}
              onClick={onGoHome}
              title="Go to IELTS Water home"
            >
              IELTS Water
            </button>{" "}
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
                {submitted ? "Reviewing" : timerText}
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
                    aria-label="Choose timer duration"
                    title="Choose timer duration"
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
              {submitted ? "Submitted" : "Submit"}
            </button>

            <button
              type="button"
              className={`${styles.button} ${styles.reset}`}
              onClick={onReset}
            >
              Reset
            </button>
          </div>
        )}
      </div>
    </header>
  );
}