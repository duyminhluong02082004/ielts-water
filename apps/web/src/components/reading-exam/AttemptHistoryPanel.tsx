"use client";

import Link from "next/link";
import type { LearningAttempt } from "../../types/learning.types";
import styles from "../../styles/readingExam.module.css";
import {
  getAttemptReviewPath,
  getReadingLessonStartPath,
} from "../../lib/reading-exam/attemptReviewReturnTarget";

type AttemptHistoryPanelProps = {
  attempts: LearningAttempt[];
  latestAttemptId?: string;
  currentAttemptId?: string;
  onClose?: () => void;
};

function formatSubmittedTime(submittedAt?: string) {
  if (!submittedAt) return "Not submitted";

  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(submittedAt));
}

function formatTimeSpent(seconds?: number) {
  if (seconds === undefined) return "Unknown time";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes === 0) {
    return `${remainingSeconds}s`;
  }

  return `${minutes}m ${remainingSeconds}s`;
}

// The "anchor" is whichever attempt this panel is shown in the context
// of — the one just submitted (ReadingExamPage's inline view) or the one
// currently being reviewed (Attempt Review's own view). Opening the
// anchor itself has nowhere more specific to return to than the lesson's
// start page; opening any other attempt should return to the anchor,
// which is a real, stable, reload-safe review of its own.
function getReturnTargetFor(attempt: LearningAttempt, anchorAttemptId?: string) {
  if (!anchorAttemptId || attempt.id === anchorAttemptId) {
    return getReadingLessonStartPath(attempt.lessonId);
  }

  return getAttemptReviewPath(attempt.lessonId, anchorAttemptId);
}

function getAttemptReviewUrl(
  lessonId: string,
  attemptId: string,
  returnTarget: string,
) {
  const params = new URLSearchParams({ returnTo: returnTarget });

  return `${getAttemptReviewPath(lessonId, attemptId)}?${params.toString()}`;
}

export function AttemptHistoryPanel({
  attempts,
  latestAttemptId,
  currentAttemptId,
  onClose,
}: AttemptHistoryPanelProps) {
  if (attempts.length === 0) {
    return null;
  }

  const anchorAttemptId = currentAttemptId ?? latestAttemptId;

  return (
    <section id="attempt-history-panel" className={styles.attemptHistoryPanel}>
      <div className={styles.attemptHistoryHeader}>
        <div>
          <p className={styles.attemptHistoryKicker}>Attempt History</p>
          <h3 className={styles.attemptHistoryTitle}>
            You have completed this test {attempts.length}{" "}
            {attempts.length === 1 ? "time" : "times"}.
          </h3>
        </div>

        <div className={styles.attemptHistoryHeaderActions}>
          <span className={styles.attemptHistoryBadge}>
            {attempts[0]?.score ?? 0}/{attempts[0]?.maxScore ?? 0} latest
          </span>

          {onClose && (
            <button
              type="button"
              className={styles.reviewToolCloseButton}
              onClick={onClose}
              aria-label="Hide attempt history"
            >
              ×
            </button>
          )}
        </div>
      </div>

      <div className={styles.attemptHistoryList}>
        {attempts.map((attempt, index) => {
          const score = attempt.score ?? 0;
          const maxScore = attempt.maxScore ?? 0;
          const wrong = Math.max(maxScore - score, 0);
          const isLatest = attempt.id === latestAttemptId;
          const isCurrent = attempt.id === currentAttemptId;

          const returnTarget = getReturnTargetFor(attempt, anchorAttemptId);
          const reviewUrl = getAttemptReviewUrl(
            attempt.lessonId,
            attempt.id,
            returnTarget,
          );

          return (
            <article
              key={attempt.id}
              className={
                isLatest
                  ? `${styles.attemptHistoryItem} ${styles.attemptHistoryItemLatest}`
                  : `${styles.attemptHistoryItem} ${styles.attemptHistoryItemPrevious}`
              }
            >
              <div className={styles.attemptHistoryMain}>
                <span className={styles.attemptNumber}>
                  Attempt {attempts.length - index}
                </span>

                <strong className={styles.attemptScore}>
                  {score}/{maxScore}
                </strong>

                <span className={styles.attemptMeta}>
                  Band estimate: {attempt.bandEstimate ?? "N/A"}
                </span>

                <div className={styles.attemptHistoryActionGroup}>
                  {isCurrent && (
                    <span className={styles.currentAttemptPill}>
                      Currently viewing
                    </span>
                  )}

                  {isLatest && !isCurrent && (
                    <span className={styles.latestAttemptPill}>
                      Just completed
                    </span>
                  )}

                  {!isCurrent && (
                    // Plain push is safe everywhere this panel renders now.
                    // It used to also render inline on the still-live
                    // /exam route right after submission, where Back
                    // landing on /exam was unsafe — Task 06 worked around
                    // that with a router.replace() special case
                    // (openFromLiveAttempt). Submission now hands off to
                    // the canonical Review route via router.replace (see
                    // ReadingExamPage's handleSubmit), so /exam is never
                    // where this panel renders post-submit anymore — every
                    // remaining caller already sits on a stable,
                    // reload-safe Review URL, so that special case was
                    // removed along with its only caller.
                    <Link
                      className={styles.reviewPreviousAttemptButton}
                      href={reviewUrl}
                    >
                      Open attempt
                    </Link>
                  )}
                </div>
              </div>

              <div className={styles.attemptHistoryDetails}>
                <span>Correct: {score}</span>
                <span>Wrong/Blank: {wrong}</span>
                <span>Time: {formatTimeSpent(attempt.timeSpentSeconds)}</span>
                <span>{formatSubmittedTime(attempt.submittedAt)}</span>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
