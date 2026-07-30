"use client";

import { useEffect, useRef, useState } from "react";

import type {
  VocabQuizGateReasonCode,
  VocabQuizPoolItem,
  VocabQuizQuestion,
  VocabQuizSession,
} from "../../lib/reading-study/vocabQuizBuilder";
import {
  buildVocabQuizSession,
  canStartVocabQuiz,
} from "../../lib/reading-study/vocabQuizBuilder";
import { recordQuizAnswer } from "../../storage/reading-study/vocabReviewStorage";

import styles from "../../styles/readingStudy.module.css";

type AnsweredQuestionResult = {
  question: VocabQuizQuestion;
  wasCorrect: boolean;
};

// This component is reused across future quiz scopes (one lesson, all
// saved words, weak words, due-for-review, etc.), so this fallback stays
// deliberately scope-neutral — never wording specific to any one scope.
// In practice this branch is rarely seen: every entry point already gates
// its own visibility/enabled state on canStartVocabQuiz before opening this
// modal, with its own scope-accurate copy (e.g. LexiconOverviewModal's "N
// saved words ready" / disabled reason). This is just the safety net for
// the pool shrinking out from under an already-open quiz.
function getGenericGateMessage(reasonCode: VocabQuizGateReasonCode | undefined) {
  if (reasonCode === "TOO_FEW_DISTINCT_ANSWERS") {
    return "Need a bit more variety — some saved meanings are too similar.";
  }

  return "Not enough saved words to start a quiz yet.";
}

// True only when every underlying pool item in this question's dedupe
// group is manual-selection-sourced — a manual note isn't a guaranteed
// clean dictionary meaning, so the UI should say "meaning / note" instead
// of implying translation quality that isn't there.
function isManualSourceQuestion(question: VocabQuizQuestion) {
  return question.poolItems.every((item) => item.sourceType === "manual");
}

function VocabQuizQuestionView({
  question,
  questionNumber,
  totalQuestions,
  correctSoFar,
  selectedOptionIndex,
  onSelectOption,
  onNext,
  isLastQuestion,
}: {
  question: VocabQuizQuestion;
  questionNumber: number;
  totalQuestions: number;
  correctSoFar: number;
  selectedOptionIndex: number | null;
  onSelectOption: (optionIndex: number) => void;
  onNext: () => void;
  isLastQuestion: boolean;
}) {
  const hasAnswered = selectedOptionIndex !== null;
  const wasCorrect = selectedOptionIndex === question.correctOptionIndex;
  const primaryItem = question.poolItems[0];
  const answerLabel = isManualSourceQuestion(question)
    ? "meaning / note"
    : "meaning";
  const progressPercent = Math.round(
    ((questionNumber - 1) / totalQuestions) * 100,
  );

  return (
    <div className={styles.vocabQuizQuestionView}>
      <div className={styles.vocabQuizProgressHeader}>
        <p className={styles.vocabQuizProgress}>
          Question {questionNumber} of {totalQuestions}
        </p>
        <p className={styles.vocabQuizScoreLive}>Score {correctSoFar}</p>
      </div>

      <div className={styles.vocabQuizProgressTrack}>
        <div
          className={styles.vocabQuizProgressFill}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <h4 className={styles.vocabQuizPrompt}>{primaryItem.prompt}</h4>
      <p className={styles.vocabQuizInstruction}>
        Choose the correct {answerLabel}.
      </p>

      <div className={styles.vocabQuizOptionGrid}>
        {question.options.map((option, optionIndex) => {
          const isCorrectOption = optionIndex === question.correctOptionIndex;
          const isSelectedOption = optionIndex === selectedOptionIndex;

          let optionStateClass = "";

          if (hasAnswered && isCorrectOption) {
            optionStateClass = styles.vocabQuizOptionCorrect;
          } else if (hasAnswered && isSelectedOption) {
            optionStateClass = styles.vocabQuizOptionWrong;
          }

          return (
            <button
              key={option}
              type="button"
              className={`${styles.vocabQuizOptionButton} ${optionStateClass}`}
              disabled={hasAnswered}
              onClick={() => onSelectOption(optionIndex)}
            >
              <span className={styles.vocabQuizOptionKeyHint}>
                {optionIndex + 1}
              </span>
              {option}
            </button>
          );
        })}
      </div>

      {!hasAnswered ? (
        <p className={styles.vocabQuizKeyboardHint}>
          Tip: press 1–4 to answer
        </p>
      ) : (
        <div
          className={`${styles.vocabQuizFeedbackBanner} ${
            wasCorrect
              ? styles.vocabQuizFeedbackBannerCorrect
              : styles.vocabQuizFeedbackBannerWrong
          }`}
        >
          <p className={styles.vocabQuizFeedbackText}>
            {wasCorrect ? "🎉 Correct!" : "Not quite — correct answer above."}
          </p>

          <button
            type="button"
            className={styles.vocabQuizNextButton}
            onClick={onNext}
          >
            {isLastQuestion ? "See Results →" : "Next Question →"}
          </button>
        </div>
      )}
    </div>
  );
}

function getSummaryHeadline({
  correctCount,
  totalQuestions,
}: {
  correctCount: number;
  totalQuestions: number;
}) {
  if (totalQuestions === 0) return "";

  const accuracy = correctCount / totalQuestions;

  if (accuracy === 1) return "🏆 Perfect run — every word locked in!";
  if (accuracy >= 0.7) return "💪 Strong round — a few more reps to lock it in.";

  return "📚 Good training round — replay to build these up.";
}

function VocabQuizSummaryView({
  answeredResults,
  totalQuestions,
  onRetry,
  onClose,
}: {
  answeredResults: AnsweredQuestionResult[];
  totalQuestions: number;
  onRetry: () => void;
  onClose: () => void;
}) {
  const correctCount = answeredResults.filter(
    (result) => result.wasCorrect,
  ).length;
  const missedResults = answeredResults.filter((result) => !result.wasCorrect);
  const accuracyPercent =
    totalQuestions === 0 ? 0 : Math.round((correctCount / totalQuestions) * 100);

  return (
    <div className={styles.vocabQuizSummaryView}>
      <p className={styles.vocabQuizSummaryHeadline}>
        {getSummaryHeadline({ correctCount, totalQuestions })}
      </p>

      <p className={styles.vocabQuizScore}>
        {correctCount} / {totalQuestions}
        <span className={styles.vocabQuizScorePercent}>
          {accuracyPercent}%
        </span>
      </p>

      {missedResults.length > 0 ? (
        <div className={styles.vocabQuizMissedList}>
          <p className={styles.lexiconSourceBarLabel}>
            Words to review again
          </p>

          {missedResults.map((result) => {
            const primaryItem = result.question.poolItems[0];
            const answerLabel = isManualSourceQuestion(result.question)
              ? "meaning / note"
              : "meaning";

            return (
              <div
                key={primaryItem.itemKey}
                className={styles.vocabQuizMissedItem}
              >
                <span className={styles.vocabQuizMissedPrompt}>
                  {primaryItem.prompt}
                </span>
                <span className={styles.vocabQuizMissedAnswer}>
                  {answerLabel}:{" "}
                  {result.question.options[result.question.correctOptionIndex]}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className={styles.lexiconEmptyState}>
          Perfect run — every word correct!
        </p>
      )}

      <div className={styles.vocabQuizSummaryActions}>
        <button
          type="button"
          className={styles.vocabBattleCta}
          onClick={onRetry}
        >
          ⚔ Retry Quiz
        </button>
        <button
          type="button"
          className={styles.modalTextAction}
          onClick={onClose}
        >
          Close
        </button>
      </div>
    </div>
  );
}

export function VocabQuizModal({
  isOpen,
  quizTitle,
  scopeLabel,
  poolItems,
  onClose,
  onSessionComplete,
}: {
  isOpen: boolean;
  quizTitle: string;
  scopeLabel: string;
  poolItems: VocabQuizPoolItem[];
  onClose: () => void;
  /** Fires once, exactly when a session reaches its summary screen — lets
   * a caller (e.g. a floating entry point elsewhere on the page) react to
   * "a quiz just got completed" without this component knowing anything
   * about who's listening or why. Purely a notification hook; doesn't
   * change quiz data, scoring, or storage. */
  onSessionComplete?: () => void;
}) {
  const [session, setSession] = useState<VocabQuizSession | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionIndex, setSelectedOptionIndex] = useState<
    number | null
  >(null);
  const [answeredResults, setAnsweredResults] = useState<
    AnsweredQuestionResult[]
  >([]);

  function startNewSession() {
    setSession(buildVocabQuizSession(poolItems));
    setCurrentIndex(0);
    setSelectedOptionIndex(null);
    setAnsweredResults([]);
  }

  // Derived values are computed unconditionally (before the `if (!isOpen)`
  // early return below) so the keyboard-shortcut effect — which needs
  // them — can be declared alongside the other hooks without breaking the
  // Rules of Hooks by being called conditionally.
  const gate = canStartVocabQuiz(poolItems);
  const totalQuestions = session?.questions.length ?? 0;
  const isSummary = currentIndex >= totalQuestions;
  const currentQuestion = session?.questions[currentIndex];
  const hasAnsweredCurrent = selectedOptionIndex !== null;

  function handleSelectOption(optionIndex: number) {
    // Guards both re-recording (a second click/keypress on an already
    // answered question) and re-selecting — this function's body runs at
    // most once per question.
    if (selectedOptionIndex !== null || !currentQuestion) return;

    const wasCorrect = optionIndex === currentQuestion.correctOptionIndex;
    const result = wasCorrect ? "correct" : "wrong";

    setSelectedOptionIndex(optionIndex);
    setAnsweredResults((previous) => [
      ...previous,
      {
        question: currentQuestion,
        wasCorrect,
      },
    ]);

    // A question can represent more than one underlying saved item (see
    // buildVocabQuizSession's dedupe grouping) — every one of them was
    // effectively just answered, so every one gets its own log entry and
    // stat update, not just the first.
    for (const poolItem of currentQuestion.poolItems) {
      recordQuizAnswer({
        lessonId: poolItem.lessonId,
        entryId: poolItem.entryId,
        mode: "multiple_choice",
        result,
      });
    }
  }

  function handleNext() {
    setSelectedOptionIndex(null);
    setCurrentIndex((previous) => previous + 1);
  }

  useEffect(() => {
    if (!isOpen) return;

    startNewSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, poolItems]);

  // Escape always closes. 1-4 select an option (only before answering);
  // Enter/Space advance to the next question (only after answering) — kept
  // in one listener since all three are "global keydown while this modal
  // is open."
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      // Space never scrolls the page while this modal is open, regardless
      // of whether it goes on to advance the quiz below.
      if (event.key === " ") {
        event.preventDefault();
      }

      if (!gate.canStart || isSummary || !currentQuestion) return;

      if (!hasAnsweredCurrent) {
        if (["1", "2", "3", "4"].includes(event.key)) {
          const optionIndex = Number(event.key) - 1;

          if (optionIndex < currentQuestion.options.length) {
            handleSelectOption(optionIndex);
          }
        }

        return;
      }

      if (event.key === "Enter" || event.key === " ") {
        handleNext();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, gate.canStart, isSummary, currentQuestion, hasAnsweredCurrent]);

  // onSessionComplete must never be called from render (setCurrentIndex's
  // updater above is a render-phase computation, and calling a parent's
  // setState from inside it triggers React's "Cannot update a component
  // while rendering a different component" error) — so it's reported here
  // instead, from an effect, the moment the quiz settles into summary.
  // hasReportedSessionCompleteRef guards against firing more than once per
  // session: the effect also re-runs whenever isSummary flips back to
  // false (Retry Quiz's startNewSession resets currentIndex) or isOpen
  // goes false (close), resetting the guard so the *next* completion — of
  // a retried or freshly reopened session — can report again.
  const hasReportedSessionCompleteRef = useRef(false);

  useEffect(() => {
    if (!isOpen || !isSummary) {
      hasReportedSessionCompleteRef.current = false;
      return;
    }

    if (hasReportedSessionCompleteRef.current) return;

    hasReportedSessionCompleteRef.current = true;
    onSessionComplete?.();
  }, [isOpen, isSummary, onSessionComplete]);

  if (!isOpen) return null;

  const correctSoFar = answeredResults.filter(
    (result) => result.wasCorrect,
  ).length;

  return (
    <div className={styles.modalOverlay} onClick={onClose}>
      <div
        className={`${styles.modalCard} ${styles.vocabQuizModalCard}`}
        role="dialog"
        aria-modal="true"
        aria-label={quizTitle}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.modalHeader}>
          <div>
            <p className={styles.detailKicker}>{quizTitle}</p>
            <h3 className={styles.modalTitle}>{scopeLabel}</h3>
          </div>

          <button
            type="button"
            className={styles.detailCloseButton}
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {!gate.canStart ? (
          <div className={styles.vocabQuizEmptyState}>
            <p className={styles.lexiconEmptyState}>
              {getGenericGateMessage(gate.reasonCode)}
            </p>
            <button
              type="button"
              className={styles.modalTextAction}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        ) : isSummary ? (
          <VocabQuizSummaryView
            answeredResults={answeredResults}
            totalQuestions={totalQuestions}
            onRetry={startNewSession}
            onClose={onClose}
          />
        ) : currentQuestion ? (
          <VocabQuizQuestionView
            question={currentQuestion}
            questionNumber={currentIndex + 1}
            totalQuestions={totalQuestions}
            correctSoFar={correctSoFar}
            selectedOptionIndex={selectedOptionIndex}
            onSelectOption={handleSelectOption}
            onNext={handleNext}
            isLastQuestion={currentIndex === totalQuestions - 1}
          />
        ) : null}
      </div>
    </div>
  );
}
