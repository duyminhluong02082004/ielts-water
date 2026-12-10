import styles from "../../styles/readingExam.module.css";
import { areReadingAnswersEquivalent } from "../../lib/reading/answerScoring";
import type { ReadingHistoricalAnswerResult } from "../../lib/reading/answerHistoricalResolution";

type QuestionNavigatorItem = {
  id: number;
  targetId: string;
  highlightQuestionId?: number;
};

export type QuestionNavigatorPassageGroup = {
  passageNumber: number;
  label: string;
  items: QuestionNavigatorItem[];
};

type QuestionNavigatorProps = {
  items: QuestionNavigatorItem[];
  passageGroups?: QuestionNavigatorPassageGroup[];
  activePassageNumber?: number | null;
  answers: Record<number, string>;
  submitted: boolean;
  activeQuestionId: number | null;
  correctAnswers: Record<number, string>;
  onJumpToQuestion: (item: QuestionNavigatorItem) => void;
  onSelectPassage?: (passageNumber: number) => void;
  onShowReviewSummary?: () => void;
  onShowAttemptHistory?: () => void;
  attemptStatusLabel?: string;

  // Historical Attempt Review only — see QuestionGroupRenderer's prop of
  // the same name. Undefined in every live context.
  historicalResults?: Record<number, ReadingHistoricalAnswerResult>;
};

function getAnsweredCount(
  items: QuestionNavigatorItem[],
  answers: Record<number, string>,
) {
  return items.filter((item) => {
    const answer = answers[item.id];

    return Boolean(answer && answer.trim());
  }).length;
}

function getQuestionRangeLabel(items: QuestionNavigatorItem[]) {
  if (items.length === 0) return "Không có câu hỏi";

  const firstId = items[0].id;
  const lastId = items[items.length - 1].id;

  if (firstId === lastId) return `Q${firstId}`;

  return `Q${firstId}–${lastId}`;
}

function getPassageTabHealthClass(answeredCount: number, totalCount: number) {
  if (totalCount === 0) return styles.navigatorPassageTabNeutral;
  if (answeredCount === totalCount) return styles.navigatorPassageTabDone;
  if (answeredCount > 0) return styles.navigatorPassageTabInProgress;

  return styles.navigatorPassageTabBlank;
}

export function QuestionNavigator({
  items,
  passageGroups = [],
  activePassageNumber,
  answers,
  submitted,
  activeQuestionId,
  correctAnswers,
  onJumpToQuestion,
  onSelectPassage,
  onShowReviewSummary,
  onShowAttemptHistory,
  attemptStatusLabel,
  historicalResults,
}: QuestionNavigatorProps) {
  const shouldShowPassageTabs = passageGroups.length > 1;

  return (
    <nav className={styles.questionNavigator} data-reading-question-navigator="">
      <div className={styles.navigatorInner}>
        <div className={styles.navigatorHeader}>
          <div className={styles.navigatorTitleGroup}>
            {submitted && (
              <div className={styles.navigatorQuickActions}>
                {attemptStatusLabel && (
                  <span className={styles.navigatorAttemptStatusPill}>
                    {attemptStatusLabel}
                  </span>
                )}

                {onShowAttemptHistory && (
                  <button
                    type="button"
                    className={styles.navigatorQuickButton}
                    onClick={onShowAttemptHistory}
                    title="Hiện lịch sử làm bài"
                    aria-label="Hiện lịch sử làm bài"
                  >
                    🕘 Lịch sử
                  </button>
                )}

                {onShowReviewSummary && (
                  <button
                    type="button"
                    className={styles.navigatorQuickButton}
                    onClick={onShowReviewSummary}
                    title="Hiện tổng kết bài làm"
                    aria-label="Hiện tổng kết bài làm"
                  >
                    📊 ↑ Xem lại
                  </button>
                )}
              </div>
            )}

            <p className={styles.navigatorLabel}>
              {shouldShowPassageTabs ? "Bài đọc & Câu hỏi" : "Câu hỏi"}
            </p>
          </div>
        </div>

        {shouldShowPassageTabs && (
          <div className={styles.navigatorPassageTabs}>
            {passageGroups.map((group) => {
              const answeredCount = getAnsweredCount(group.items, answers);
              const totalCount = group.items.length;
              const blankCount = Math.max(totalCount - answeredCount, 0);
              const isActive = activePassageNumber === group.passageNumber;

              let tabClass = `${styles.navigatorPassageTab} ${getPassageTabHealthClass(
                answeredCount,
                totalCount,
              )}`;

              if (isActive) {
                tabClass += ` ${styles.navigatorPassageTabActive}`;
              }

              return (
                <button
                  key={group.passageNumber}
                  type="button"
                  className={tabClass}
                  onClick={() => onSelectPassage?.(group.passageNumber)}
                  title={`${group.label}: đã trả lời ${answeredCount}/${totalCount}`}
                >
                  <span className={styles.navigatorPassageTabMain}>
                    {group.label}
                  </span>

                  <span className={styles.navigatorPassageTabRange}>
                    {getQuestionRangeLabel(group.items)}
                  </span>

                  <span className={styles.navigatorPassageTabMeta}>
                    {answeredCount}/{totalCount}
                    {blankCount > 0 ? ` · bỏ trống ${blankCount}` : " · hoàn thành"}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className={styles.navigatorButtons}>
          {items.map((item) => {
            const answer = answers[item.id];
            const hasAnswered = Boolean(answer && answer.trim());
            const hasCorrectAnswer = Boolean(correctAnswers[item.id]);
            const historical = historicalResults?.[item.id];

            const isCorrect =
              submitted &&
              hasCorrectAnswer &&
              hasAnswered &&
              (historical
                ? historical.isCorrect
                : areReadingAnswersEquivalent(answer, correctAnswers[item.id]));

            const isWrong =
              submitted && hasCorrectAnswer && hasAnswered && !isCorrect;

            const isUnanswered =
              submitted && hasCorrectAnswer && !hasAnswered;

            const isActive = activeQuestionId === item.highlightQuestionId;

            let buttonClass = styles.navigatorButton;

            if (!submitted && hasAnswered) {
              buttonClass += ` ${styles.navigatorButtonAnswered}`;
            }

            if (submitted && isCorrect) {
              buttonClass += ` ${styles.navigatorButtonCorrect}`;
            }

            if (submitted && isWrong) {
              buttonClass += ` ${styles.navigatorButtonWrong}`;
            }

            if (submitted && isUnanswered) {
              buttonClass += ` ${styles.navigatorButtonUnanswered}`;
            }

            if (isActive) {
              buttonClass += ` ${styles.navigatorButtonActive}`;
            }

            return (
              <button
                key={item.id}
                type="button"
                className={buttonClass}
                onClick={() => onJumpToQuestion(item)}
                title={
                  submitted && hasCorrectAnswer
                    ? isCorrect
                      ? "Đúng"
                      : isWrong
                        ? "Sai"
                        : "Chưa trả lời"
                    : `Câu hỏi ${item.id}`
                }
              >
                {item.id}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}