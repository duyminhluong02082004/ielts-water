"use client";

import type { VocabularyOverviewStats } from "../../lib/vocabulary/vocabularyData";
import type { VocabularyReviewQueueSummary } from "../../lib/vocabulary/reviewQueue";

type VocabularyStatsHeroProps = {
  stats: VocabularyOverviewStats;
  reviewSummary: VocabularyReviewQueueSummary;
};

// RD-21C: a pure intro/KPI banner now — Review and Quiz, previously the
// button row here, moved to their own explicit "Today's Review" section
// (TodaysReviewCard) so Review reads as the page's first learning action,
// not one of three buttons in a stats banner. The "Đến hạn ôn hôm nay" KPI
// tile stays as an informational number only.
//
// VOC-06D: this hero must never present learning-strength/mastery KPIs —
// VocabularySmartCollections now owns that (the canonical derived-state
// counts). The two tiles this used to show here ("Đang học"/"Đã thuộc")
// read straight off the raw scheduler `SavedLexiconStatus`, which can
// disagree with the derived state for the same words, so keeping both on
// screen let the page contradict itself under near-identical labels. Only
// neutral, non-derived facts belong here: total saved, due-today, and
// lessons represented (stats.learning/known/newItems stay computed in
// VocabularyOverviewStats for any other consumer — this is presentation
// cleanup only, not a data-model change).
export function VocabularyStatsHero({
  stats,
  reviewSummary,
}: VocabularyStatsHeroProps) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-900 via-cyan-950 to-slate-950 text-white p-6 md:p-8 mb-6 shadow-xl border border-cyan-800/40">
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/30 text-cyan-300 text-xs font-semibold mb-3">
          <span>🔤</span> Sổ từ vựng liên kỹ năng
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white mb-2">
          Từ vựng của bạn
        </h1>
        <p className="text-cyan-100/80 text-sm max-w-xl leading-relaxed">
          Tổng hợp và quản lý toàn bộ từ vựng bạn đã lưu từ các bài đọc, bài luyện tập và câu ngữ cảnh trong IELTS Water.
        </p>
      </div>

      {/* KPI Stats Grid — neutral, non-derived facts only (VOC-06D); learning
          strength/mastery lives exclusively in VocabularySmartCollections
          below. */}
      <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4 mt-6 pt-6 border-t border-cyan-800/50">
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-3.5 border border-white/10">
          <div className="text-xs font-medium text-cyan-200/70 mb-1">Tổng từ đã lưu</div>
          <div className="text-2xl md:text-3xl font-black text-white">{stats.total}</div>
        </div>

        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-3.5 border border-white/10">
          <div className="text-xs font-medium text-cyan-200/70 mb-1">Đến hạn ôn hôm nay</div>
          <div className="text-2xl md:text-3xl font-black text-cyan-300">{reviewSummary.dueCount}</div>
        </div>

        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-3.5 border border-white/10">
          <div className="text-xs font-medium text-cyan-200/70 mb-1">Bài đọc đã khai thác</div>
          <div className="text-2xl md:text-3xl font-black text-white">{stats.lessonsCoveredCount}</div>
        </div>
      </div>
    </div>
  );
}
