"use client";

import Link from "next/link";

type LessonContextHeaderProps = {
  lessonTitle: string;
  savedCount: number;
  dueCount: number;
  onStartLessonReview: () => void;
};

// RD-21C: renders in place of the global VocabularyStatsHero/dashboard
// sections when the page was reached through RD-21B's `?lessonId=` bridge.
// Makes the promised "Review N due words" action from Reading Review
// immediately visible here, rather than leaving the learner on a
// generically filtered grid with no obvious next step. The review action
// reuses the exact same VocabularyReviewQueueModal/scheduler as everywhere
// else on this page — only the `items` it's given are pre-filtered to this
// lesson (see VocabularyPage), never a second queue implementation.
export function LessonContextHeader({
  lessonTitle,
  savedCount,
  dueCount,
  onStartLessonReview,
}: LessonContextHeaderProps) {
  const hasDue = dueCount > 0;

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-900 via-cyan-950 to-slate-950 text-white p-6 md:p-8 mb-8 shadow-xl border border-cyan-800/40">
      <div className="absolute top-0 right-0 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

      <div className="relative z-10">
        <Link
          href="/vocabulary"
          className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-200/80 hover:text-white mb-4 transition-colors"
        >
          ← Tất cả từ vựng
        </Link>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1
              className="text-2xl md:text-3xl font-extrabold tracking-tight text-white mb-2"
              title={lessonTitle}
            >
              {lessonTitle}
            </h1>
            <p className="text-cyan-100/80 text-sm">
              {savedCount} từ đã lưu
              {hasDue ? ` · ${dueCount} từ đến hạn ôn` : ""}
            </p>
          </div>

          {hasDue && (
            <button
              type="button"
              onClick={onStartLessonReview}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-sm bg-cyan-400 hover:bg-cyan-300 text-cyan-950 shadow-lg shadow-cyan-500/25 transition-all self-start lg:self-auto"
            >
              🗓️ Ôn {dueCount} từ đến hạn →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
