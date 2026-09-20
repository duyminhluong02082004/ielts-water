"use client";

type VocabularyReviewCompactBarProps = {
  dueCount: number;
  onStartReview: () => void;
  onStartQuiz: () => void;
  canQuiz: boolean;
};

// VOC-10 Phase 2C: below lg, VocabularyReviewPreviewRail's full card (due
// count + up to 5 term names + two buttons) no longer has a permanent
// right rail to live in — and the instruction is explicit that Review
// must stay reachable "without permanently rendering the entire desktop
// right rail below the library," not that the same full card should just
// be restacked under the grid. This is a deliberately smaller, single-line
// alternative carrying only the one actionable fact (how many words are
// due) and the one primary action (start review), plus the same secondary
// Quiz entry point — not a second review-summary component with its own
// due computation (dueCount is passed in from the same
// summarizeVocabularyReviewQueue call VocabularyReviewPreviewRail uses).
export function VocabularyReviewCompactBar({
  dueCount,
  onStartReview,
  onStartQuiz,
  canQuiz,
}: VocabularyReviewCompactBarProps) {
  const hasDue = dueCount > 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 shadow-sm flex items-center justify-between gap-3">
      <p className="text-sm text-slate-700 truncate">
        {hasDue ? `🗓️ ${dueCount} từ đang đến hạn ôn` : "Chưa có từ nào cần ôn"}
      </p>
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onStartQuiz}
          disabled={!canQuiz}
          className={`text-xs font-semibold ${
            canQuiz ? "text-slate-500 hover:text-cyan-800" : "text-slate-300 cursor-not-allowed"
          }`}
        >
          ⚡ Quiz
        </button>
        {hasDue && (
          <button
            type="button"
            onClick={onStartReview}
            className="px-3 py-1.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
          >
            Bắt đầu ôn tập →
          </button>
        )}
      </div>
    </div>
  );
}
