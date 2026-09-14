"use client";

// RD-21C: the page's first meaningful learning action. Reuses the exact
// same due-count/start-review/quiz wiring VocabularyStatsHero used to own
// (summarizeVocabularyReviewQueue, onStartReviewQueue, onStartQuiz,
// canQuiz) — no new scheduler, no new review logic, just its own explicit
// section instead of being folded into the stats banner. Review is
// system-directed due practice and stays the primary action; Quiz is
// learner-chosen extra practice and stays visually secondary.
type TodaysReviewCardProps = {
  dueCount: number;
  newDueCount: number;
  learningDueCount: number;
  onStartReviewQueue: () => void;
  onStartQuiz: () => void;
  canQuiz: boolean;
};

export function TodaysReviewCard({
  dueCount,
  newDueCount,
  learningDueCount,
  onStartReviewQueue,
  onStartQuiz,
  canQuiz,
}: TodaysReviewCardProps) {
  const hasDueItems = dueCount > 0;

  return (
    <section className="bg-white rounded-2xl border border-slate-200/80 p-5 md:p-6 shadow-sm mb-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-wide text-cyan-800 mb-1">
            Ôn tập hôm nay
          </h2>

          {hasDueItems ? (
            <>
              <p className="text-lg font-extrabold text-slate-900">
                {dueCount} từ đã đến hạn ôn tập
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {newDueCount} từ mới · {learningDueCount} từ đang ôn
              </p>
            </>
          ) : (
            <>
              <p className="text-lg font-extrabold text-slate-900">
                Bạn đã ôn hết rồi! 🎉
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Hiện không có từ nào đến hạn ôn tập.
              </p>
            </>
          )}
        </div>

        <div className="flex flex-col items-stretch sm:items-end gap-1.5">
          {hasDueItems && (
            <button
              type="button"
              onClick={onStartReviewQueue}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm bg-cyan-700 hover:bg-cyan-800 text-white shadow-md transition-colors"
            >
              🗓️ Bắt đầu ôn tập →
            </button>
          )}

          <button
            type="button"
            onClick={onStartQuiz}
            disabled={!canQuiz}
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${
              canQuiz
                ? "text-slate-500 hover:text-cyan-800 hover:bg-cyan-50"
                : "text-slate-300 cursor-not-allowed"
            }`}
          >
            ⚡ {canQuiz ? "Hoặc thử Quiz nhanh" : "Quiz cần tối thiểu 4 từ"}
          </button>
        </div>
      </div>
    </section>
  );
}
