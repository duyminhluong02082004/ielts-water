import { useState } from "react";
import type { ReadingQuestion } from "../../types/reading.types";
import type {
  LearningMode,
  PracticeAssistUsage,
} from "../../types/learning.types";
import type { ReadingHistoricalAnswerResult } from "../../lib/reading/answerHistoricalResolution";
import styles from "../../styles/readingExam.module.css";
import {
  getReviewSummary,
  getStudyHelpUsageSummary,
  isAnswerCorrect,
} from "./review.utils";

type ReviewSummaryBarProps = {
  questions: ReadingQuestion[];
  answers: Record<number, string>;
  onJumpToQuestion: (questionId: number) => void;
  onClose?: () => void;

  // Historical Attempt Review only — see QuestionGroupRenderer's prop of
  // the same name. Undefined in every live context.
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>;

  // LI-01A (Study Help Usage Summary): the finalized attempt's own mode and
  // assistUsage, read-only — Practice Assist economy only ever exists for
  // PRACTICE attempts (see PracticeAssistUsage's doc comment), so the block
  // below only ever renders when attemptMode === "PRACTICE". Absent
  // assistUsage on a PRACTICE attempt means "not recorded" (an older
  // attempt from before this field existed), never "zero" — see
  // getStudyHelpUsageSummary's caller below for that distinction.
  attemptMode?: LearningMode;
  assistUsage?: PracticeAssistUsage;
};

type QuestionStatus = "correct" | "wrong" | "unanswered";

function formatQuestionType(type: string) {
  return type
    .toLowerCase()
    .split("_")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

function getQuestionStatus(
  question: ReadingQuestion,
  answers: Record<number, string>,
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>,
): QuestionStatus {
  const answer = answers[question.id];

  if (!answer || !answer.trim()) {
    return "unanswered";
  }

  const historical = historicalResults?.[question.id];
  const isCorrect = historical
    ? historical.isCorrect
    : isAnswerCorrect(answer, question.correctAnswer);

  if (isCorrect) {
    return "correct";
  }

  return "wrong";
}

function getPerformanceLevel(correct: number, total: number) {
  if (total === 0) return "empty";

  const ratio = correct / total;

  if (ratio === 1) return "perfect";
  if (ratio >= 0.75) return "strong";
  if (ratio >= 0.5) return "okay";

  return "weak";
}

function getAccuracyPercent(correct: number, total: number) {
  if (total === 0) return 0;

  return Math.round((correct / total) * 100);
}

function getProgressClass(level: string) {
  if (level === "perfect") return styles.reviewProgressPerfect;
  if (level === "strong") return styles.reviewProgressStrong;
  if (level === "okay") return styles.reviewProgressOkay;

  return styles.reviewProgressWeak;
}

function getBreakdownClass(level: string) {
  if (level === "perfect") return styles.reviewBreakdownPerfect;
  if (level === "strong") return styles.reviewBreakdownStrong;
  if (level === "okay") return styles.reviewBreakdownOkay;

  return styles.reviewBreakdownWeak;
}

function getStatusIcon(status: QuestionStatus) {
  if (status === "correct") return "✓";
  if (status === "wrong") return "×";

  return "–";
}

export function ReviewSummaryBar({
  questions,
  answers,
  onJumpToQuestion,
  onClose,
  historicalResults,
  attemptMode,
  assistUsage,
}: ReviewSummaryBarProps) {
  const summary = getReviewSummary(questions, answers, historicalResults);
  const [openTypes, setOpenTypes] = useState<Record<string, boolean>>({});

  // LI-01A: Practice Assist economy only ever applies to PRACTICE attempts
  // (see PracticeAssistUsage's doc comment) — EXAM/STUDY/REVIEW never had a
  // wallet to summarize, so the block below renders nothing for them.
  const isStudyHelpHistoryVisible = attemptMode === "PRACTICE";
  const studyHelpUsage = assistUsage
    ? getStudyHelpUsageSummary(assistUsage)
    : null;

  const overallPercent = getAccuracyPercent(summary.correct, summary.total);
  const overallLevel = getPerformanceLevel(summary.correct, summary.total);

  function toggleType(type: string) {
    setOpenTypes((current) => ({
      ...current,
      [type]: !current[type],
    }));
  }

  return (
    <section id="review-summary-bar" className={styles.reviewSummaryBar}>
      <div className={styles.reviewSummaryTopRow}>
        <div>
          <p className={styles.reviewSummaryLabel}>Review Summary</p>
          <h3 className={styles.reviewSummaryTitle}>Answer overview</h3>
        </div>

        {onClose && (
          <button
            type="button"
            className={styles.reviewToolCloseButton}
            onClick={onClose}
            aria-label="Hide review summary"
          >
            ×
          </button>
        )}
      </div>

      <div className={styles.reviewSummaryMain}>
        <div className={styles.reviewSummaryScoreBlock}>
          <p className={styles.reviewSummaryScore}>
            {summary.correct}/{summary.total}
          </p>
        </div>

        <div className={styles.reviewSummaryProgressBlock}>
          <div className={styles.reviewSummaryProgressTrack}>
            <div
              className={`${styles.reviewSummaryProgressFill} ${getProgressClass(
                overallLevel,
              )}`}
              style={{ width: `${overallPercent}%` }}
            />
          </div>

          <div className={styles.reviewSummaryStats}>
            <span className={styles.reviewStatCorrect}>
              Correct: {summary.correct}
            </span>
            <span className={styles.reviewStatWrong}>
              Wrong: {summary.wrong}
            </span>
            <span className={styles.reviewStatUnanswered}>
              Blank: {summary.unanswered}
            </span>
          </div>
        </div>
      </div>

      <div className={styles.reviewBreakdown}>
        {Object.entries(summary.byType).map(([type, value]) => {
          const questionsOfType = questions.filter(
            (question) => question.questionType === type,
          );

          const isOpen = Boolean(openTypes[type]);
          const percent = getAccuracyPercent(value.correct, value.total);
          const level = getPerformanceLevel(value.correct, value.total);

          return (
            <div key={type} className={styles.reviewBreakdownGroup}>
              <button
                type="button"
                className={`${styles.reviewBreakdownItem} ${getBreakdownClass(
                  level,
                )}`}
                onClick={() => toggleType(type)}
              >
                <span className={styles.reviewBreakdownLeft}>
                  <span className={styles.reviewBreakdownChevron}>
                    {isOpen ? "▾" : "▸"}
                  </span>

                  <span className={styles.reviewBreakdownType}>
                    {formatQuestionType(type)}
                  </span>
                </span>

                <span className={styles.reviewBreakdownRight}>
                  <span className={styles.reviewMiniHealthTrack}>
                    <span
                      className={`${styles.reviewMiniHealthFill} ${getProgressClass(
                        level,
                      )}`}
                      style={{ width: `${percent}%` }}
                    />
                  </span>

                  <strong>
                    {value.correct}/{value.total}
                  </strong>
                </span>
              </button>

              {isOpen && (
                <div className={styles.reviewQuestionChips}>
                  {questionsOfType.map((question) => {
                    const status = getQuestionStatus(
                      question,
                      answers,
                      historicalResults,
                    );

                    return (
                      <button
                        key={question.id}
                        type="button"
                        className={`${styles.reviewQuestionChip} ${
                          status === "correct"
                            ? styles.reviewQuestionChipCorrect
                            : status === "wrong"
                              ? styles.reviewQuestionChipWrong
                              : styles.reviewQuestionChipUnanswered
                        }`}
                        onClick={() => onJumpToQuestion(question.id)}
                        title={`Jump to question ${question.questionNumber}`}
                      >
                        <span className={styles.reviewQuestionChipIcon}>
                          {getStatusIcon(status)}
                        </span>
                        <span>Q{question.questionNumber}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {isStudyHelpHistoryVisible && (
        <div className={styles.studyHelpHistory}>
          <p className={styles.studyHelpHistoryLabel}>Study Help history</p>
          <p className={styles.studyHelpHistorySubtitle}>
            What you unlocked during this Practice attempt.
          </p>

          {studyHelpUsage ? (
            <>
              <div className={styles.studyHelpHistoryMetrics}>
                <div className={styles.studyHelpHistoryMetric}>
                  <span className={styles.studyHelpHistoryMetricValue}>
                    {studyHelpUsage.creditsSpent} / {studyHelpUsage.creditsBudget}
                  </span>
                  <span className={styles.studyHelpHistoryMetricLabel}>
                    Credits spent
                  </span>
                </div>

                <div className={styles.studyHelpHistoryMetric}>
                  <span className={styles.studyHelpHistoryMetricValue}>
                    {studyHelpUsage.totalUnlocked}
                  </span>
                  <span className={styles.studyHelpHistoryMetricLabel}>
                    Unlocked
                  </span>
                </div>
              </div>

              {studyHelpUsage.totalUnlocked > 0 ? (
                <div className={styles.studyHelpHistoryBreakdown}>
                  <span className={styles.studyHelpHistoryBreakdownItem}>
                    Gist: {studyHelpUsage.gistCount}
                  </span>
                  <span className={styles.studyHelpHistoryBreakdownItem}>
                    Sentence Help: {studyHelpUsage.sentenceHelpCount}
                  </span>
                  <span className={styles.studyHelpHistoryBreakdownItem}>
                    Teacher Lexicon: {studyHelpUsage.teacherLexiconCount}
                  </span>
                  <span className={styles.studyHelpHistoryBreakdownItem}>
                    Question Language: {studyHelpUsage.questionLanguageCount}
                  </span>
                </div>
              ) : (
                <p className={styles.studyHelpHistoryEmpty}>
                  No Study Help was unlocked in this attempt.
                </p>
              )}
            </>
          ) : (
            <p className={styles.studyHelpHistoryEmpty}>
              Study Help history wasn&rsquo;t recorded for this attempt.
            </p>
          )}
        </div>
      )}
    </section>
  );
}