"use client";

export type VocabularyLibraryView = "all" | "favorites" | "recent" | "due";

type VocabularyLibraryNavProps = {
  activeView: VocabularyLibraryView;
  onSelectView: (view: VocabularyLibraryView) => void;
  totalCount: number;
  favoritesCount: number;
  dueCount: number;
};

// VOC-10 Phase 2A: four real, truthful views — each a preset over the
// existing VocabularyFilterQuery (favoritesOnly/dueOnly/sort), not a new
// filter concept. No Sources section yet (deferred: all provenance is
// Reading today, and sourceKind is capture mechanics, not the cross-skill
// taxonomy this nav will eventually need) — sourceKind stays reachable as
// a quiet secondary filter in VocabularyFilterBar instead.
const NAV_ITEMS: {
  view: VocabularyLibraryView;
  label: string;
  icon: string;
}[] = [
  { view: "all", label: "Tất cả", icon: "📚" },
  { view: "favorites", label: "Yêu thích", icon: "⭐" },
  { view: "recent", label: "Mới thêm", icon: "🆕" },
  { view: "due", label: "Cần xem lại", icon: "🗓️" },
];

export function VocabularyLibraryNav({
  activeView,
  onSelectView,
  totalCount,
  favoritesCount,
  dueCount,
}: VocabularyLibraryNavProps) {
  // "Mới thêm" deliberately has no count badge: for V1 it is an
  // ordering-oriented view over the same set "Tất cả" already shows, so a
  // badge here would either duplicate totalCount or imply a subset that
  // doesn't exist.
  function countFor(view: VocabularyLibraryView): number | null {
    if (view === "all") return totalCount;
    if (view === "favorites") return favoritesCount;
    if (view === "due") return dueCount;
    return null;
  }

  return (
    <nav
      aria-label="Điều hướng sổ từ vựng"
      className="flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0"
    >
      {NAV_ITEMS.map(({ view, label, icon }) => {
        const isActive = activeView === view;
        const count = countFor(view);

        return (
          <button
            key={view}
            type="button"
            onClick={() => onSelectView(view)}
            aria-current={isActive ? "true" : undefined}
            className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap text-left transition-colors ${
              isActive
                ? "bg-cyan-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span className="flex items-center gap-2">
              <span aria-hidden="true">{icon}</span>
              {label}
            </span>
            {count !== null && (
              <span
                className={`text-xs font-bold ${
                  isActive ? "text-cyan-100" : "text-slate-400"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
