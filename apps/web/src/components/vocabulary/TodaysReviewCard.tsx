"use client";

// RD-21C: the page's first meaningful learning action. Reuses the exact
// same due-count/start-review/quiz wiring VocabularyStatsHero used to own
// (summarizeVocabularyReviewQueue, onStartReviewQueue, onStartQuiz,
// canQuiz) — no new scheduler, no new review logic, just its own explicit
// section instead of being folded into the stats banner. Review is
// system-directed due practice and stays the primary action; Quiz is
// learner-chosen extra practice and stays visually secondary.
//
// VOC-06C: `dueLearningStateBreakdown` answers the owner's core message —
// being due does NOT mean weak. A word due today can already be "Đã vững";
// this line makes that visible right where the learner is about to start a
// review, without turning this card into a fifth Smart Collection (that
// section lives separately, see VocabularySmartCollections).
export type DueLearningStateBreakdown = {
  needsAttentionCount: number;
  /** still_learning + getting_stronger combined — kept as one compact
   * bucket here on purpose; the full 4-way split already lives in the
   * Smart Collections section above. */
  stillProgressingCount: number;
  masteredCount: number;
};

type TodaysReviewCardProps = {
  dueCount: number;
  newDueCount: number;
  learningDueCount: number;
  dueLearningStateBreakdown: DueLearningStateBreakdown;
  onStartReviewQueue: () => void;
  onStartQuiz: () => void;
  canQuiz: boolean;
};

export function TodaysReviewCard({
  dueCount,
  newDueCount,
  learningDueCount,
  dueLearningStateBreakdown,
  onStartReviewQueue,
  onStartQuiz,
  canQuiz,
}: TodaysReviewCardProps) {
  const hasDueItems = dueCount > 0;

  const breakdownParts = [
    dueLearningStateBreakdown.needsAttentionCount > 0
      ? `${dueLearningStateBreakdown.needsAttentionCount} cần chú ý`
      : null,
    dueLearningStateBreakdown.stillProgressingCount > 0
      ? `${dueLearningStateBreakdown.stillProgressingCount} đang học/củng cố`
      : null,
    dueLearningStateBreakdown.masteredCount > 0
      ? `${dueLearningStateBreakdown.masteredCount} đã vững nhưng đến hạn kiểm tra lại`
      : null,
  ].filter((part): part is string => part !== null);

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
              {breakdownParts.length > 0 ? (
                <p className="text-xs text-slate-500 mt-0.5">
                  {breakdownParts.join(" · ")}
                </p>
              ) : (
                <p className="text-xs text-slate-500 mt-0.5">
                  {newDueCount} từ mới · {learningDueCount} từ đang ôn
                </p>
              )}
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

          <div className="flex flex-col items-stretch sm:items-end">
            <button
              type="button"
              onClick={onStartQuiz}
              disabled={!canQuiz}
              title="Luyện thêm — không ảnh hưởng đến lịch ôn hay tiến độ ghi nhớ"
              className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${
                canQuiz
                  ? "text-slate-500 hover:text-cyan-800 hover:bg-cyan-50"
                  : "text-slate-300 cursor-not-allowed"
              }`}
            >
              ⚡ {canQuiz ? "Hoặc thử Quiz nhanh" : "Quiz cần tối thiểu 4 từ"}
            </button>
            {/* VOC-06C §12: Quiz is extra practice, never scheduled review
                — this must stay visible, not only a hover tooltip, so a
                learner never assumes Quiz drives review progress. */}
            <p className="text-[10px] text-slate-400 px-3">
              Luyện thêm — không tính vào lịch ôn
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
