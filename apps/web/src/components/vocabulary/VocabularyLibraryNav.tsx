"use client";

import { useState } from "react";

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

// VOC-10 Phase 2C: below lg, the four-item horizontal chip strip this nav
// used to render (overflow-x-auto row) was an "endless chip strip" that
// permanently consumed a row of vertical space on every screen. Replaced
// with a single compact trigger showing only the active view, which opens
// a small dropdown panel to switch — the same "trigger + backdrop-closes-
// on-outside-click" shape as this app's other overlay/sheet UI (e.g.
// AppHeader's mobile nav sheet), just sized for a 4-item local control
// rather than the whole site's navigation. The lg: vertical list is
// unchanged.
export function VocabularyLibraryNav({
  activeView,
  onSelectView,
  totalCount,
  favoritesCount,
  dueCount,
}: VocabularyLibraryNavProps) {
  const [isOpen, setIsOpen] = useState(false);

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

  const activeItem = NAV_ITEMS.find((item) => item.view === activeView) ?? NAV_ITEMS[0];
  const activeCount = countFor(activeView);

  function handleSelect(view: VocabularyLibraryView) {
    onSelectView(view);
    setIsOpen(false);
  }

  return (
    <>
      <nav
        aria-label="Điều hướng sổ từ vựng"
        className="hidden lg:flex lg:flex-col gap-1.5"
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

      <div className="lg:hidden relative">
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-haspopup="true"
          aria-expanded={isOpen}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 shadow-sm"
        >
          <span className="flex items-center gap-2">
            <span aria-hidden="true">{activeItem.icon}</span>
            {activeItem.label}
            {activeCount !== null && (
              <span className="text-xs font-bold text-slate-400">{activeCount}</span>
            )}
          </span>
          <span aria-hidden="true" className="text-slate-400">
            {isOpen ? "▲" : "▼"}
          </span>
        </button>

        {isOpen && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setIsOpen(false)}
              aria-hidden="true"
            />
            <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white rounded-xl border border-slate-200 shadow-lg p-1.5 flex flex-col gap-1">
              {NAV_ITEMS.map(({ view, label, icon }) => {
                const isActive = activeView === view;
                const count = countFor(view);

                return (
                  <button
                    key={view}
                    type="button"
                    onClick={() => handleSelect(view)}
                    aria-current={isActive ? "true" : undefined}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-semibold text-left transition-colors ${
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
            </div>
          </>
        )}
      </div>
    </>
  );
}
