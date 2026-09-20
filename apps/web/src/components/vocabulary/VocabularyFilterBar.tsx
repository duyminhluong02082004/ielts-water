"use client";

import type { VocabularyFilterQuery } from "../../lib/vocabulary/vocabularyData";

type LessonOption = {
  id: string;
  title: string;
};

type VocabularyFilterBarProps = {
  query: VocabularyFilterQuery;
  onQueryChange: (nextQuery: Partial<VocabularyFilterQuery>) => void;
  lessonOptions: LessonOption[];
  totalResults: number;
};

export function VocabularyFilterBar({
  query,
  onQueryChange,
  lessonOptions,
  totalResults,
}: VocabularyFilterBarProps) {
  const currentSort = query.sort || "newest";

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm mb-6 flex flex-col gap-4">
      {/* Search Input — VOC-10 Phase 2A: Due/Favorites/status are now
          first-class left-rail views, not filter-bar controls; keeping both
          would be two competing UIs for the same state. */}
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm select-none">
          🔍
        </span>
        <input
          type="text"
          className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-cyan-600/30 text-slate-900 placeholder:text-slate-400 transition-all"
          placeholder="Tìm theo từ tiếng Anh, nghĩa tiếng Việt, ghi chú..."
          value={query.searchQuery || ""}
          onChange={(e) => onQueryChange({ searchQuery: e.target.value })}
        />
        {query.searchQuery && (
          <button
            type="button"
            onClick={() => onQueryChange({ searchQuery: "" })}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
          >
            ✕
          </button>
        )}
      </div>

      {/* Secondary Filters: Lesson, Source, Level, Sort — retained as a
          quiet row so this capability isn't lost, even though sourceKind's
          Sources-nav promotion is deferred past Phase 2A. */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Lesson Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Bài học:</span>
            <select
              value={query.lessonId || "all"}
              onChange={(e) => onQueryChange({ lessonId: e.target.value })}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-1 focus:ring-cyan-600"
            >
              <option value="all">Tất cả bài học</option>
              {lessonOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.title}
                </option>
              ))}
            </select>
          </div>

          {/* Level Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Trình độ:</span>
            <select
              value={query.level || "all"}
              onChange={(e) => onQueryChange({ level: e.target.value })}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-1 focus:ring-cyan-600"
            >
              <option value="all">Tất cả trình độ</option>
              <option value="B1">B1</option>
              <option value="B2">B2</option>
              <option value="C1">C1</option>
              <option value="C2">C2</option>
            </select>
          </div>

          {/* Source Kind Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Nguồn:</span>
            <select
              value={query.sourceKind || "all"}
              onChange={(e) =>
                onQueryChange({
                  sourceKind: e.target
                    .value as VocabularyFilterQuery["sourceKind"],
                })
              }
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-1 focus:ring-cyan-600"
            >
              <option value="all">Tất cả nguồn</option>
              <option value="teacher">Từ điển bài đọc (Teacher)</option>
              <option value="manual">Từ tự bôi đen lưu (Manual)</option>
              <option value="quick_translate">Dịch nhanh (Quick Translate)</option>
            </select>
          </div>
        </div>

        {/* Sort & Result count */}
        <div className="flex items-center gap-3 ml-auto">
          <span className="text-slate-400">
            Hiển thị: <strong className="text-slate-700 font-bold">{totalResults}</strong> từ
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Sắp xếp:</span>
            <select
              value={currentSort}
              onChange={(e) =>
                onQueryChange({
                  sort: e.target.value as VocabularyFilterQuery["sort"],
                })
              }
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-1 focus:ring-cyan-600"
            >
              <option value="newest">Mới lưu nhất</option>
              <option value="oldest">Lưu cũ nhất</option>
              <option value="az">A → Z</option>
              <option value="za">Z → A</option>
              <option value="due_soonest">Đến hạn sớm nhất</option>
              <option value="review_needed">Cần ôn tập gấp</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
