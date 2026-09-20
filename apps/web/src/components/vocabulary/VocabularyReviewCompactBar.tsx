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
    <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      {/* VOC-10 Phase 3D — this line was found truncating mid-word on
          narrow mobile widths ("3 từ đang đế..."), squeezed by the two
          buttons sharing its row. Two fixes together: (1) shortened to
          match VocabularyReviewPreviewRail's own wording for the same
          fact (dropping the redundant trailing "ôn"); (2) `flex-wrap` on
          the row so that when the label plus both buttons genuinely don't
          fit on one line, the buttons wrap to their own line instead of
          squeezing the label into an ellipsis — verified in-browser this
          keeps the full due-count line readable at 390px and 360px
          without truncation, for any due-count magnitude, not just the
          reported one. `min-w-0` still lets `truncate` apply as a last
          resort if a single line is ever narrower than the label alone
          (e.g. a very large due count on an even narrower device). */}
      <p className="text-sm text-slate-700 truncate min-w-0">
        {hasDue ? `🗓️ ${dueCount} từ đang đến hạn` : "Chưa có từ nào cần ôn"}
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
