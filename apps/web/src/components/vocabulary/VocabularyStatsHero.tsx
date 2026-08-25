"use client";

import Link from "next/link";
import type { VocabularyOverviewStats } from "../../lib/vocabulary/vocabularyData";

type VocabularyStatsHeroProps = {
  stats: VocabularyOverviewStats;
  onStartQuiz: () => void;
  canQuiz: boolean;
};

export function VocabularyStatsHero({
  stats,
  onStartQuiz,
  canQuiz,
}: VocabularyStatsHeroProps) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-900 via-cyan-950 to-slate-950 text-white p-6 md:p-8 mb-8 shadow-xl border border-cyan-800/40">
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
      <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div>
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

        {/* Quick Quiz CTA */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onStartQuiz}
            disabled={!canQuiz}
            className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold text-sm shadow-lg transition-all ${
              canQuiz
                ? "bg-cyan-400 hover:bg-cyan-300 text-cyan-950 shadow-cyan-500/25 hover:scale-[1.02] active:scale-[0.98]"
                : "bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-700"
            }`}
          >
            <span>⚡</span>
            <span>{canQuiz ? "Ôn tập ngay (Quiz)" : "Lưu tối thiểu 4 từ để ôn tập"}</span>
          </button>

          <Link
            href="/reading"
            className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl font-semibold text-sm bg-white/10 hover:bg-white/15 text-white border border-white/10 transition-colors"
          >
            <span>📖</span>
            <span>Khám phá bài đọc</span>
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 md:gap-4 mt-6 pt-6 border-t border-cyan-800/50">
        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-3.5 border border-white/10">
          <div className="text-xs font-medium text-cyan-200/70 mb-1">Tổng từ đã lưu</div>
          <div className="text-2xl md:text-3xl font-black text-white">{stats.total}</div>
        </div>

        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-3.5 border border-white/10">
          <div className="text-xs font-medium text-amber-300/80 mb-1">Đang học (Learning)</div>
          <div className="text-2xl md:text-3xl font-black text-amber-300">{stats.learning + stats.newItems}</div>
        </div>

        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-3.5 border border-white/10">
          <div className="text-xs font-medium text-emerald-300/80 mb-1">Đã thuộc (Mastered)</div>
          <div className="text-2xl md:text-3xl font-black text-emerald-300">{stats.known}</div>
        </div>

        <div className="bg-white/5 backdrop-blur-sm rounded-2xl p-3.5 border border-white/10">
          <div className="text-xs font-medium text-cyan-200/70 mb-1">Bài đọc đã khai thác</div>
          <div className="text-2xl md:text-3xl font-black text-cyan-300">{stats.lessonsCoveredCount}</div>
        </div>
      </div>
    </div>
  );
}
