"use client";

import { useEffect, useMemo, useRef, useState } from "react";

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
import {
  listSavedLexiconItems,
  upsertSavedLexiconItem,
} from "../../storage/reading-study/vocabPackStorage";
import { saveLexiconEntry } from "../../storage/savedLexicon.storage";
import { addManualLexiconSelection } from "../../storage/reading-study/manualLexiconStorage";

import styles from "../../styles/readingStudy.module.css";

type AnsweredQuestionResult = {
  question: VocabQuizQuestion;
  wasCorrect: boolean;
};

function getGenericGateMessage(reasonCode: VocabQuizGateReasonCode | undefined) {
  if (reasonCode === "TOO_FEW_DISTINCT_ANSWERS") {
    return "Cần thêm từ vựng đa dạng hơn — một số nghĩa từ vựng quá giống nhau.";
  }

  return "Chưa có đủ từ vựng để bắt đầu bài trắc nghiệm.";
}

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
    ? "nghĩa / ghi chú"
    : "nghĩa Tiếng Việt";
  const progressPercent = Math.round(
    ((questionNumber - 1) / totalQuestions) * 100,
  );

  return (
    <div className={styles.vocabQuizQuestionView}>
      <div className={styles.vocabQuizProgressHeader}>
        <p className={styles.vocabQuizProgress}>
          Câu {questionNumber} / {totalQuestions}
        </p>
        <p className={styles.vocabQuizScoreLive}>Điểm: {correctSoFar}</p>
      </div>

      <div className={styles.vocabQuizProgressTrack}>
        <div
          className={styles.vocabQuizProgressFill}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <h4 className={styles.vocabQuizPrompt}>{primaryItem.prompt}</h4>
      <p className={styles.vocabQuizInstruction}>
        Chọn {answerLabel} chính xác nhất bên dưới.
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
          Mẹo: Phím 1–4 để chọn đáp án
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
            {wasCorrect
              ? "🎉 Chính xác!"
              : "Chưa đúng — đáp án chính xác ở ô màu xanh."}
          </p>

          <button
            type="button"
            className={styles.vocabQuizNextButton}
            onClick={onNext}
          >
            {isLastQuestion ? "Xem Kết Quả Bài Làm →" : "Câu Tiếp Theo →"}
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

  if (accuracy === 1) return "🏆 Xuất sắc! Bạn đã trả lời đúng 100% tất cả các từ vựng!";
  if (accuracy >= 0.7) return "💪 Kết quả rất tốt! Luyện tập thêm để ghi nhớ sâu hơn.";

  return "📚 Lần rèn luyện tốt! Hãy làm lại bài để ôn kỹ các từ chưa thuộc.";
}

function VocabQuizSummaryView({
  answeredResults,
  totalQuestions,
  lessonId,
  onRetry,
  onClose,
}: {
  answeredResults: AnsweredQuestionResult[];
  totalQuestions: number;
  lessonId?: string;
  onRetry: () => void;
  onClose: () => void;
}) {
  const correctCount = answeredResults.filter(
    (result) => result.wasCorrect,
  ).length;
  const accuracyPercent =
    totalQuestions === 0 ? 0 : Math.round((correctCount / totalQuestions) * 100);

  // Extract all unique entries featured in this quiz
  const distinctQuizEntries = useMemo(() => {
    const map = new Map<
      string,
      {
        entryId: string;
        prompt: string;
        meaning: string;
        lessonId?: string;
        sourceType: string;
      }
    >();
    answeredResults.forEach((res) => {
      res.question.poolItems.forEach((item) => {
        if (!map.has(item.entryId)) {
          map.set(item.entryId, {
            entryId: item.entryId,
            prompt: item.prompt,
            meaning: res.question.options[res.question.correctOptionIndex],
            lessonId: item.lessonId,
            sourceType: item.sourceType,
          });
        }
      });
    });
    return Array.from(map.values());
  }, [answeredResults]);

  // Read currently saved entry IDs directly from LocalStorage
  const [savedEntryIdSet, setSavedEntryIdSet] = useState<Set<string>>(() => {
    const saved = listSavedLexiconItems().map((item) => item.entryId);
    let manuals: string[] = [];
    if (typeof window !== "undefined" && window.localStorage) {
      try {
        const raw = window.localStorage.getItem("ielts-water:manual-selections");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            manuals = parsed.map((m: { id: string }) => m.id);
          }
        }
      } catch (err) {
        console.error("Error reading manual selections:", err);
      }
    }
    return new Set([...saved, ...manuals]);
  });

  // State for checkboxes (all checked by default)
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(() => {
    return new Set(distinctQuizEntries.map((e) => e.entryId));
  });

  const [savedSuccessMessage, setSavedSuccessMessage] = useState<string | null>(
    null,
  );

  const toggleSelectEntry = (entryId: string) => {
    setSelectedEntryIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedEntryIds.size === distinctQuizEntries.length) {
      setSelectedEntryIds(new Set());
    } else {
      setSelectedEntryIds(new Set(distinctQuizEntries.map((e) => e.entryId)));
    }
  };

  const handleSaveSelectedWords = () => {
    if (selectedEntryIds.size === 0) return;

    let newlySavedCount = 0;

    selectedEntryIds.forEach((entryId) => {
      const entry = distinctQuizEntries.find((e) => e.entryId === entryId);
      const targetLessonId = entry?.lessonId ?? lessonId ?? "general";

      if (!savedEntryIdSet.has(entryId)) {
        newlySavedCount += 1;
      }

      if (entry?.sourceType === "manual") {
        addManualLexiconSelection({
          lessonId: targetLessonId,
          passageNumber: 1,
          paragraphId: "p1",
          selectedText: entry.prompt,
          contextSentence: entry.prompt,
          note: entry.meaning,
        });
      } else {
        upsertSavedLexiconItem({
          entryId,
          lessonId: targetLessonId,
        });

        saveLexiconEntry({
          entryId,
          lessonId: targetLessonId,
          savedFromPackIds: [],
          status: "new",
          difficulty: 3,
        });
      }
    });

    // Update local saved set so UI immediately reflects newly saved items
    setSavedEntryIdSet((prev) => {
      const next = new Set(prev);
      selectedEntryIds.forEach((id) => next.add(id));
      return next;
    });

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("ielts-water:storage-updated"));
      window.dispatchEvent(new Event("storage"));
    }

    setSavedSuccessMessage(
      `✓ Đã lưu ${selectedEntryIds.size} từ vựng (${newlySavedCount} từ mới) vào Sổ từ vựng cá nhân!`,
    );
  };

  const newWordsCount = distinctQuizEntries.filter(
    (e) => !savedEntryIdSet.has(e.entryId),
  ).length;

  return (
    <div className={styles.vocabQuizSummaryView}>
      <p className={styles.vocabQuizSummaryHeadline}>
        {getSummaryHeadline({ correctCount, totalQuestions })}
      </p>

      <p className={styles.vocabQuizScore}>
        {correctCount} / {totalQuestions}
        <span className={styles.vocabQuizScorePercent}>
          ({accuracyPercent}% chính xác)
        </span>
      </p>

      {/* Feature requested by user: Save words to Vault with checkboxes */}
      <div className="mt-2 rounded-2xl border border-cyan-200 bg-cyan-50/50 p-4">
        <div className="flex items-center justify-between gap-2 mb-3 pb-2 border-b border-cyan-100">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-cyan-800">
              Lưu từ vựng vào Sổ từ vựng cá nhân
            </p>
            <p className="text-xs text-slate-600">
              {newWordsCount > 0
                ? `Có ${newWordsCount} từ vựng mới chưa có trong Kho`
                : "Tất cả các từ vựng này đã có trong Kho từ vựng của bạn"}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleSelectAll}
            className="text-xs font-bold text-cyan-700 hover:text-cyan-900 bg-cyan-100 hover:bg-cyan-200 px-3 py-1.5 rounded-full transition-colors"
          >
            {selectedEntryIds.size === distinctQuizEntries.length
              ? "Bỏ chọn tất cả"
              : "Chọn tất cả"}
          </button>
        </div>

        <div className="max-h-56 overflow-y-auto pr-1 grid gap-1.5 mb-3">
          {distinctQuizEntries.map((entry) => {
            const isChecked = selectedEntryIds.has(entry.entryId);
            const isAlreadySaved = savedEntryIdSet.has(entry.entryId);

            return (
              <label
                key={entry.entryId}
                className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border text-xs cursor-pointer transition-all ${
                  isChecked
                    ? "bg-white border-cyan-400 shadow-sm text-slate-900 font-bold"
                    : "bg-white/60 border-slate-200 text-slate-500 opacity-70 hover:opacity-100"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelectEntry(entry.entryId)}
                    className="w-4 h-4 rounded text-cyan-600 focus:ring-cyan-500 cursor-pointer"
                  />
                  <span className="truncate text-sm font-extrabold text-slate-900">
                    {entry.prompt}
                  </span>
                  {isAlreadySaved ? (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                      ✓ Đã có trong Kho
                    </span>
                  ) : (
                    <span className="text-[10px] bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-bold">
                      ✨ Từ mới
                    </span>
                  )}
                </div>
                <span className="truncate text-slate-600 font-medium text-right">
                  {entry.meaning}
                </span>
              </label>
            );
          })}
        </div>

        {savedSuccessMessage ? (
          <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-900 text-xs font-bold flex items-center justify-between">
            <span>{savedSuccessMessage}</span>
            <span className="text-emerald-700 text-sm">✓</span>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleSaveSelectedWords}
            disabled={selectedEntryIds.size === 0}
            className="w-full py-2.5 px-4 rounded-xl bg-cyan-700 hover:bg-cyan-800 disabled:bg-slate-300 text-white text-xs font-black uppercase tracking-wider shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
          >
            <span>📥 Lưu {selectedEntryIds.size} từ đã chọn vào Sổ từ vựng</span>
          </button>
        )}
      </div>

      <div className={styles.vocabQuizSummaryActions}>
        <button
          type="button"
          className={styles.vocabBattleCta}
          onClick={onRetry}
        >
          ⚔ Làm lại trắc nghiệm
        </button>
        <button
          type="button"
          className={styles.modalTextAction}
          onClick={onClose}
        >
          Đóng
        </button>
      </div>
    </div>
  );
}

export function VocabQuizModal({
  isOpen,
  quizTitle = "Trắc nghiệm từ vựng",
  scopeLabel,
  poolItems,
  onClose,
  onSessionComplete,
}: {
  isOpen: boolean;
  quizTitle?: string;
  scopeLabel: string;
  poolItems: VocabQuizPoolItem[];
  onClose: () => void;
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

  const gate = canStartVocabQuiz(poolItems);
  const totalQuestions = session?.questions.length ?? 0;
  const isSummary = currentIndex >= totalQuestions;
  const currentQuestion = session?.questions[currentIndex];
  const hasAnsweredCurrent = selectedOptionIndex !== null;

  function handleSelectOption(optionIndex: number) {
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

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }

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
            <p className={styles.detailKicker}>
              {quizTitle === "Vocabulary Battle" ? "TRẮC NGHIỆM TỪ VỰNG" : quizTitle}
            </p>
            <h3 className={styles.modalTitle}>{scopeLabel}</h3>
          </div>

          <button
            type="button"
            className={styles.detailCloseButton}
            onClick={onClose}
          >
            Đóng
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
              Đóng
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
