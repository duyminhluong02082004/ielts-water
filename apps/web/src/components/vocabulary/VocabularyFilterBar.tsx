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
  const currentStatus = query.status || "all";
  const currentSort = query.sort || "newest";

  const statusTabs = [
    { value: "all", label: "Tất cả" },
    { value: "new", label: "Mới lưu" },
    { value: "learning", label: "Đang học" },
    { value: "known", label: "Đã thuộc" },
  ] as const;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm mb-6 flex flex-col gap-4">
      {/* Search Input and Status Tabs */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Bar */}
        <div className="relative flex-1">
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

        {/* Due-only shortcut, then status tabs */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onQueryChange({ dueOnly: !query.dueOnly })}
            className={`text-xs font-semibold px-3 py-2 rounded-xl border whitespace-nowrap transition-colors ${
              query.dueOnly
                ? "bg-cyan-700 text-white border-cyan-700"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
            title="Chỉ hiện những từ đã tới hạn ôn theo lịch"
          >
            🗓️ Đến hạn ôn
          </button>

          {/* VOC-10 Phase 1B: a temporary filter-bar toggle — the same
              query-driven boolean pattern as "Đến hạn ôn" above. This chrome
              location is expected to move to a left-rail "Favorites" item in
              Phase 2; query.favoritesOnly itself is not expected to change. */}
          <button
            type="button"
            onClick={() => onQueryChange({ favoritesOnly: !query.favoritesOnly })}
            className={`text-xs font-semibold px-3 py-2 rounded-xl border whitespace-nowrap transition-colors ${
              query.favoritesOnly
                ? "bg-amber-500 text-white border-amber-500"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
            title="Chỉ hiện những từ đã đánh dấu yêu thích"
            aria-pressed={Boolean(query.favoritesOnly)}
          >
            ⭐ Yêu thích
          </button>

          <div className="flex items-center p-1 bg-slate-100/80 rounded-xl gap-1 overflow-x-auto">
          {statusTabs.map((tab) => {
            const isActive = currentStatus === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => onQueryChange({ status: tab.value })}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap transition-all ${
                  isActive
                    ? "bg-white text-cyan-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          </div>
        </div>
      </div>

      {/* Secondary Filters: Lesson, Level, Sort */}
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
