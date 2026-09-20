"use client";

type VocabularyReviewPreviewRailProps = {
  dueCount: number;
  previewTerms: string[];
  onStartReview: () => void;
  onStartQuiz: () => void;
  canQuiz: boolean;
  /**
   * VOC-10 Phase 2C: merged onto this component's own root `<aside>`,
   * never a wrapping `<div>` — see VocabularyItemInspector's identical
   * `className` doc comment for why a wrapper breaks `lg:sticky` in this
   * grid (confirmed live, same fix applied to both rail states).
   */
  className?: string;
};

// VOC-10 Phase 2A: the right rail's no-selection state. Deliberately not
// a re-shaped copy of VocabularyStatsHero's KPI tiles — `dueCount` and
// `previewTerms` both come from the exact same real queue construction
// (buildVocabularyReviewQueue/summarizeVocabularyReviewQueue) the review
// modal itself uses, not a second due computation. Item selection/
// inspector is Phase 2B; this component only ever renders the
// no-selection state.
export function VocabularyReviewPreviewRail({
  dueCount,
  previewTerms,
  onStartReview,
  onStartQuiz,
  canQuiz,
  className = "",
}: VocabularyReviewPreviewRailProps) {
  const hasDue = dueCount > 0;

  return (
    <aside
      className={`bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm lg:sticky lg:top-6 ${className}`}
    >
      <h2 className="text-sm font-bold uppercase tracking-wide text-cyan-800 mb-3">
        Chờ bạn xem lại
      </h2>

      {hasDue ? (
        <>
          <p className="text-sm font-semibold text-slate-800 mb-3">
            {dueCount} từ đang đến hạn
          </p>
          <ul className="space-y-1.5 mb-4">
            {previewTerms.map((term) => (
              <li
                key={term}
                className="text-sm text-slate-600 truncate"
                title={term}
              >
                • {term}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onStartReview}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-bold text-sm bg-cyan-700 hover:bg-cyan-800 text-white shadow-md transition-colors mb-3"
          >
            🗓️ Bắt đầu ôn tập →
          </button>
        </>
      ) : (
        <p className="text-sm text-slate-500 mb-4">Chưa có từ nào cần ôn</p>
      )}

      <button
        type="button"
        onClick={onStartQuiz}
        disabled={!canQuiz}
        className={`w-full text-xs font-semibold px-3 py-2 rounded-lg transition-colors ${
          canQuiz
            ? "text-slate-500 hover:text-cyan-800 hover:bg-cyan-50"
            : "text-slate-300 cursor-not-allowed"
        }`}
      >
        ⚡ {canQuiz ? "Quiz nhanh" : "Quiz cần tối thiểu 4 từ"}
      </button>
    </aside>
  );
}
