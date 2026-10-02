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

      {/* Secondary Filters: Lesson, Level, Source, Sort, result count —
          retained as a quiet row so this capability isn't lost, even
          though sourceKind's Sources-nav promotion is deferred past
          Phase 2A.
          Visual polish: previously two pre-grouped blocks
          (lesson/level/source on the left, count+sort pushed right via
          ml-auto) that wrapped as whole blocks — fine at the old full
          page width, but in the shell's narrower center the second block
          had nowhere to go and dropped to its own line, reading as an
          accidental wrap rather than a deliberate layout. Flattened into
          one flex-wrap row of individual controls instead, so wrapping
          (when it happens) moves one control at a time and looks
          intentional at any width — the same "respond to real available
          space, not a breakpoint" idea as the card grid above, just via
          flex-wrap rather than CSS grid, since these controls are
          naturally different widths and forcing them into equal grid
          tracks would look worse, not better. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-3 border-t border-slate-100 text-xs">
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
            <option value="mistake">Từ trong câu làm sai</option>
            <option value="account">Lưu từ thiết bị khác</option>
          </select>
        </div>

        {/* Sort */}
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

        {/* Result count — trails the controls; wraps onto its own line
            alone (not dragging a whole block with it) if space is tight. */}
        <span className="text-slate-400 ml-auto">
          Hiển thị: <strong className="text-slate-700 font-bold">{totalResults}</strong> từ
        </span>
      </div>
    </div>
  );
}
