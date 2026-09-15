"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { UnifiedVocabularyItem } from "../../lib/vocabulary/vocabularyData";
import {
  DEFAULT_REVIEW_SESSION_SIZE,
  buildVocabularyReviewQueue,
  getSchedulingState,
} from "../../lib/vocabulary/reviewQueue";
import {
  formatIntervalLabel,
  previewGradeIntervals,
  type VocabReviewGrade,
  type VocabReviewSchedulingState,
} from "../../lib/vocabulary/reviewScheduler";
import {
  listVocabReviewLogsByEntry,
  recordReviewQueueGrade,
} from "../../storage/reading-study/vocabReviewStorage";
import { deriveVocabularyLearningState } from "../../lib/vocabulary/learningState";
import { LEARNING_STATE_LABELS } from "../../lib/vocabulary/learningStateCopy";
import { speakEntryText } from "../../lib/reading-study/speech";

type ReviewCard = {
  /** Unique per appearance — an "again" card comes back as a new card. */
  cardKey: string;
  item: UnifiedVocabularyItem;
  state: VocabReviewSchedulingState;
  isRelearn: boolean;
};

type VocabularyReviewQueueModalProps = {
  items: UnifiedVocabularyItem[];
  sessionSize?: number;
  onClose: () => void;
  onSessionProgress: () => void;
};

const GRADE_BUTTONS: {
  grade: VocabReviewGrade;
  label: string;
  hint: string;
  shortcut: string;
  className: string;
}[] = [
  {
    grade: "again",
    label: "Học lại",
    hint: "Chưa nhớ được",
    shortcut: "1",
    className: "bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200",
  },
  {
    grade: "hard",
    label: "Khó",
    hint: "Nhớ chật vật",
    shortcut: "2",
    className: "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200",
  },
  {
    grade: "good",
    label: "Tốt",
    hint: "Nhớ được",
    shortcut: "3",
    className: "bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border-cyan-200",
  },
  {
    grade: "easy",
    label: "Dễ",
    hint: "Nhớ ngay",
    shortcut: "4",
    className:
      "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200",
  },
];

function toReviewCard(
  item: UnifiedVocabularyItem,
  appearance: number,
): ReviewCard {
  return {
    cardKey: `${item.lessonId}:${item.id}:${appearance}`,
    item,
    state: getSchedulingState(item),
    isRelearn: appearance > 0,
  };
}

export function VocabularyReviewQueueModal({
  items,
  sessionSize = DEFAULT_REVIEW_SESSION_SIZE,
  onClose,
  onSessionProgress,
}: VocabularyReviewQueueModalProps) {
  // The queue is built once per session: grading a card must not silently
  // re-shuffle the remaining cards under the learner.
  const [queue, setQueue] = useState<ReviewCard[]>(() =>
    buildVocabularyReviewQueue(items, {
      now: new Date(),
      limit: sessionSize,
    }).map((item) => toReviewCard(item, 0)),
  );
  const [isAnswerShown, setIsAnswerShown] = useState(false);
  const [gradedCount, setGradedCount] = useState(0);
  // VOC-06C: real post-grade derived-state counts (the same canonical
  // deriveVocabularyLearningState every other surface uses), not a
  // "was this grade Again" / "did the interval cross 21" heuristic — see
  // handleGrade below. "still_learning" outcomes are deliberately not
  // counted here: an unremarkable "no notable change yet" result isn't
  // worth its own completion-screen tile.
  const [needsAttentionCount, setNeedsAttentionCount] = useState(0);
  const [gettingStrongerCount, setGettingStrongerCount] = useState(0);
  const [masteredCount, setMasteredCount] = useState(0);
  const [lastScheduleLabel, setLastScheduleLabel] = useState<string | null>(
    null,
  );

  const [plannedCardCount] = useState(() => queue.length);
  const currentCard = queue[0] ?? null;
  const isFinished = currentCard === null;

  const gradePreview = useMemo(() => {
    if (!currentCard) return null;
    return previewGradeIntervals(currentCard.state, new Date());
  }, [currentCard]);

  const handleGrade = useCallback(
    (grade: VocabReviewGrade) => {
      if (!currentCard || !isAnswerShown) return;

      const outcome = recordReviewQueueGrade({
        lessonId: currentCard.item.lessonId,
        entryId: currentCard.item.id,
        grade,
        state: currentCard.state,
      });

      setGradedCount((count) => count + 1);

      // Re-read this word's own log history (now including the entry
      // recordReviewQueueGrade just wrote above) and run it through the
      // exact same canonical derivation the rest of the app uses — the
      // completion screen can never drift from what this word's own card
      // shows afterward.
      const freshLogs = listVocabReviewLogsByEntry(
        currentCard.item.lessonId,
        currentCard.item.id,
      );
      const postGradeState = deriveVocabularyLearningState({
        reviewIntervalDays: outcome.intervalDays,
        logs: freshLogs,
      }).state;

      if (postGradeState === "needs_attention") {
        setNeedsAttentionCount((count) => count + 1);
      } else if (postGradeState === "getting_stronger") {
        setGettingStrongerCount((count) => count + 1);
      } else if (postGradeState === "mastered") {
        setMasteredCount((count) => count + 1);
      }

      setLastScheduleLabel(
        `${currentCard.item.term} → ${formatIntervalLabel(outcome.intervalDays)}`,
      );

      setQueue((previousQueue) => {
        const [head, ...rest] = previousQueue;
        if (!head) return previousQueue;

        if (grade !== "again") return rest;

        // Requeue behind the next few cards so the learner sees it again in
        // this sitting, but not immediately after the answer was on screen.
        const relearnCard: ReviewCard = {
          cardKey: `${head.cardKey}:again${gradedCount}`,
          item: head.item,
          state: {
            ...head.state,
            difficulty: outcome.difficulty,
            reviewCount: head.state.reviewCount + 1,
            intervalDays: outcome.intervalDays,
            status: outcome.status,
          },
          isRelearn: true,
        };

        const insertAt = Math.min(2, rest.length);
        return [
          ...rest.slice(0, insertAt),
          relearnCard,
          ...rest.slice(insertAt),
        ];
      });

      setIsAnswerShown(false);
      onSessionProgress();
    },
    [currentCard, gradedCount, isAnswerShown, onSessionProgress],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (isFinished) return;

      if (!isAnswerShown) {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          setIsAnswerShown(true);
        }
        return;
      }

      const gradeButton = GRADE_BUTTONS.find(
        (button) => button.shortcut === event.key,
      );
      if (gradeButton) {
        event.preventDefault();
        handleGrade(gradeButton.grade);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleGrade, isAnswerShown, isFinished, onClose]);

  const progressPercent =
    plannedCardCount === 0
      ? 100
      : Math.min(100, Math.round((gradedCount / plannedCardCount) * 100));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Hàng đợi ôn tập từ vựng"
    >
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Session header */}
        <div className="bg-gradient-to-r from-cyan-900 to-slate-900 text-white px-5 py-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <div className="text-xs font-semibold text-cyan-300 uppercase tracking-wide">
                Ôn tập theo lịch
              </div>
              <h2 className="text-lg font-bold">
                {isFinished
                  ? "Xong phiên ôn hôm nay"
                  : `Còn ${queue.length} thẻ trong phiên này`}
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="text-white/70 hover:text-white hover:bg-white/10 w-8 h-8 rounded-lg transition-colors"
              aria-label="Đóng phiên ôn tập"
            >
              ✕
            </button>
          </div>

          <div className="h-1.5 bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {isFinished ? (
          <div className="p-6 sm:p-10 text-center">
            <div className="text-4xl mb-3">{gradedCount > 0 ? "🎉" : "✅"}</div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">
              {gradedCount > 0
                ? "Bạn đã ôn hết số từ đến hạn"
                : "Hiện không có từ nào đến hạn"}
            </h3>
            <p className="text-sm text-slate-600 mb-6 max-w-md mx-auto leading-relaxed">
              {gradedCount > 0
                ? "Mỗi từ đã được xếp lịch ôn lại theo mức độ bạn tự chấm. Quay lại đúng hạn để giữ nhịp ghi nhớ."
                : "Hãy lưu thêm từ mới trong bài đọc, hoặc quay lại khi các từ đã lưu tới hạn ôn."}
            </p>

            {gradedCount > 0 && (
              // VOC-06C: real derived-state counts (deriveVocabularyLearningState,
              // re-run per word right after its own grade — see handleGrade),
              // not the old "Again grade" / "interval ≥ 21" heuristics. Only
              // shown where this session's own data honestly supports them.
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-lg mx-auto mb-6 text-center">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3">
                  <div className="text-2xl font-black text-slate-900">
                    {gradedCount}
                  </div>
                  <div className="text-xs text-slate-500 font-medium">
                    Lượt ôn
                  </div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3">
                  <div className="text-2xl font-black text-rose-700">
                    {needsAttentionCount}
                  </div>
                  <div className="text-xs text-rose-600 font-medium">
                    {LEARNING_STATE_LABELS.needs_attention}
                  </div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3">
                  <div className="text-2xl font-black text-amber-700">
                    {gettingStrongerCount}
                  </div>
                  <div className="text-xs text-amber-600 font-medium">
                    {LEARNING_STATE_LABELS.getting_stronger}
                  </div>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
                  <div className="text-2xl font-black text-emerald-700">
                    {masteredCount}
                  </div>
                  <div className="text-xs text-emerald-600 font-medium">
                    {LEARNING_STATE_LABELS.mastered}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-sm transition-colors"
            >
              Quay lại sổ từ vựng
            </button>
          </div>
        ) : (
          <div className="p-5 sm:p-7">
            {/* Card front */}
            <div className="text-center mb-5">
              <div className="flex flex-wrap items-center justify-center gap-2 mb-3 text-xs">
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                  📍 {currentCard.item.lessonTitle}
                </span>
                {currentCard.item.level && (
                  <span className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200 font-bold">
                    {currentCard.item.level}
                  </span>
                )}
                {currentCard.state.reviewCount === 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                    Từ mới
                  </span>
                )}
                {currentCard.isRelearn && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                    Học lại
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center gap-2 mb-1">
                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {currentCard.item.term}
                </h3>
                <button
                  type="button"
                  onClick={() => speakEntryText(currentCard.item.term)}
                  className="w-8 h-8 rounded-full text-slate-400 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
                  aria-label={`Nghe phát âm từ ${currentCard.item.term}`}
                >
                  🔊
                </button>
              </div>

              {(currentCard.item.ipaUK || currentCard.item.ipaUS) && (
                <div className="text-xs text-slate-500 font-mono flex justify-center gap-3">
                  {currentCard.item.ipaUK && (
                    <span>UK: /{currentCard.item.ipaUK}/</span>
                  )}
                  {currentCard.item.ipaUS && (
                    <span>US: /{currentCard.item.ipaUS}/</span>
                  )}
                </div>
              )}
            </div>

            {/* Card back */}
            {isAnswerShown ? (
              <div className="border-t border-slate-100 pt-5 space-y-3">
                <div className="text-lg font-bold text-cyan-950 text-center">
                  {currentCard.item.meaningVi}
                </div>

                {currentCard.item.simpleMeaningEn && (
                  <p className="text-sm text-slate-600 italic text-center">
                    &ldquo;{currentCard.item.simpleMeaningEn}&rdquo;
                  </p>
                )}

                {currentCard.item.contextSentence && (
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs text-slate-700">
                    <div className="font-medium text-slate-500 mb-1">
                      Ngữ cảnh bài đọc:
                    </div>
                    <p className="italic text-slate-800 leading-relaxed">
                      &ldquo;{currentCard.item.contextSentence}&rdquo;
                    </p>
                  </div>
                )}

                {(currentCard.item.synonyms.length > 0 ||
                  currentCard.item.collocations.length > 0) && (
                  <div className="flex flex-wrap justify-center gap-2 text-xs">
                    {currentCard.item.collocations
                      .slice(0, 3)
                      .map((collocation) => (
                        <span
                          key={collocation}
                          className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md"
                        >
                          + {collocation}
                        </span>
                      ))}
                    {currentCard.item.synonyms.slice(0, 3).map((synonym) => (
                      <span
                        key={synonym}
                        className="bg-emerald-50 text-emerald-800 border border-emerald-100 px-2 py-0.5 rounded-md"
                      >
                        ≈ {synonym}
                      </span>
                    ))}
                  </div>
                )}

                <div>
                  <p className="text-xs text-slate-500 text-center mb-0.5">
                    Bạn nhớ từ này ở mức nào?
                  </p>
                  {/* VOC-06C §10: the minimum explanation needed — how well
                      they recalled it, and that it changes when the word
                      comes back — never ease factors/multipliers/formulas. */}
                  <p className="text-[11px] text-slate-400 text-center mb-2">
                    Chọn đúng với khả năng nhớ thực tế — lựa chọn của bạn sẽ
                    thay đổi thời điểm từ này quay lại ôn.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {GRADE_BUTTONS.map((button) => (
                      <button
                        key={button.grade}
                        type="button"
                        onClick={() => handleGrade(button.grade)}
                        className={`border rounded-xl px-3 py-2.5 text-center transition-colors ${button.className}`}
                      >
                        <div className="text-sm font-bold">{button.label}</div>
                        <div className="text-[11px] opacity-80">
                          {button.hint}
                        </div>
                        <div className="text-[11px] font-semibold mt-0.5">
                          {gradePreview
                            ? formatIntervalLabel(gradePreview[button.grade])
                            : ""}
                        </div>
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-400 text-center mt-2">
                    Phím tắt: 1 · 2 · 3 · 4
                  </p>
                </div>
              </div>
            ) : (
              <div className="border-t border-slate-100 pt-5 text-center">
                <p className="text-sm text-slate-500 mb-4">
                  Tự nhớ lại nghĩa của từ, sau đó mở đáp án để đối chiếu.
                </p>
                <button
                  type="button"
                  onClick={() => setIsAnswerShown(true)}
                  className="px-6 py-3 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white font-bold text-sm transition-colors"
                >
                  Hiện nghĩa (Space)
                </button>
              </div>
            )}

            {lastScheduleLabel && (
              <p className="text-[11px] text-slate-400 text-center mt-4 truncate">
                Vừa xếp lịch: {lastScheduleLabel}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
