"use client";

import { useState } from "react";
import type { CreateVocabularyCollectionResult } from "../../types/vocabularyCollection.types";
import {
  formatVocabularyCollectionNameError,
  type VocabularyCollectionWithResolvedCount,
} from "../../lib/vocabulary/vocabularyData";
import { VocabularyCollectionCreateForm } from "./VocabularyCollectionCreateForm";

export type VocabularyLibraryView = "all" | "favorites" | "recent" | "due";

/**
 * VOC-10 Phase 3B — the discriminated navigation scope. System views and
 * learner-created Collections are two different navigation axes (locked
 * by the owner) — deliberately NOT merged into one enum, and deliberately
 * NOT a `collectionId` field bolted onto `VocabularyFilterQuery`
 * (Collections are a scope you navigate INTO, not a secondary filter that
 * composes underneath a scope; search/lesson/sourceKind/level/sort are
 * the secondary filters, and they compose with either scope the same
 * way). Exhaustive union so a caller can never construct an invalid
 * "system collection" or omit the id a collection scope needs.
 */
export type VocabularyLibraryScope =
  | { kind: "system"; view: VocabularyLibraryView }
  | { kind: "collection"; collectionId: string };

type VocabularyLibraryNavProps = {
  activeScope: VocabularyLibraryScope;
  onSelectScope: (scope: VocabularyLibraryScope) => void;
  totalCount: number;
  favoritesCount: number;
  dueCount: number;
  /** Already resolved-count-computed by the caller (see
   * `listVocabularyCollectionsWithResolvedCounts` in vocabularyData.ts) —
   * this component never computes counts itself. ROOT-ONLY (Phase 2 safety
   * invariant, unchanged by Phase 3) — this is the exact peer list rendered
   * as nav rows; it must never widen to include nested folders. */
  collections: VocabularyCollectionWithResolvedCount[];
  /**
   * Folder Hierarchy Phase 3 — the id of the active scope's ROOT ancestor
   * (itself, if the active scope already IS a root), computed by the
   * caller via `getVocabularyCollectionRootAncestorId` from the FULL-depth
   * data. Drives which root row highlights — `null` when no Collection is
   * active, or when the active folder's ancestry cannot be safely proven
   * (never guesses a root in that case). Does NOT change what this
   * component renders as rows (still exactly `collections` above).
   */
  activeRootAncestorId: string | null;
  /**
   * Folder Hierarchy Phase 3 (final navigation semantics) — the FULL-depth
   * resolved active Collection, kept ONLY as the corrupted-ancestry
   * fallback for the trigger's label/count, never for row rendering and
   * no longer the primary source. This component is the compact/mobile
   * representation of the TOP-LEVEL Vocabulary navigation — its trigger
   * must show the active ROOT BRANCH (via `activeRootAncestorId` resolved
   * against the root-only `collections` list below), never the exact
   * nested folder (that distinction is answered separately by the Phase 3
   * mobile Up control + `VocabularyCollectionHeader`, not duplicated
   * here). This prop is consulted only when `activeRootAncestorId` cannot
   * be resolved into a row in `collections` (a corrupted ancestor chain,
   * per `getVocabularyCollectionRootAncestorId`'s own contract) — in that
   * case the active Collection's own name is an honest display-only
   * fallback, never a fabricated root, and never a false "Tất cả". `null`
   * when no Collection is active.
   */
  activeCollectionForDisplay: VocabularyCollectionWithResolvedCount | null;
  /** Returns the Phase 3A validation result so this component can show
   * the owner-locked Vietnamese copy inline without the caller needing
   * to know anything about error codes. */
  onCreateCollection: (name: string) => CreateVocabularyCollectionResult;
  /** Folder Hierarchy Phase 5 — opens Organization Manager, the GLOBAL
   * folder-structure surface. A small secondary text button inside the
   * "Bộ từ của tôi" section header (never a gear/settings icon, never a
   * peer of "+ Tạo bộ") — reached from the same `renderCollectionsSection`
   * both the desktop list and the mobile dropdown already share, so
   * Manager's entry point is available on both from this one call site. */
  onOpenOrganizationManager: () => void;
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
// AppHeader's mobile nav sheet), just sized for a local control rather
// than the whole site's navigation. The lg: vertical list is unchanged.
//
// VOC-10 Phase 3B: both the lg: vertical list and the compact dropdown
// gain a second section below the 4 system views — "Bộ từ của tôi" — kept
// visually and structurally separate (own header label, own button list),
// never merged into NAV_ITEMS. The create-collection inline form's state
// is declared once and referenced from both renders (same dual-mount
// pattern the rest of this component already uses for its two
// breakpoint variants), since only one is ever CSS-visible at a time.
export function VocabularyLibraryNav({
  activeScope,
  onSelectScope,
  totalCount,
  favoritesCount,
  dueCount,
  collections,
  activeRootAncestorId,
  activeCollectionForDisplay,
  onCreateCollection,
  onOpenOrganizationManager,
}: VocabularyLibraryNavProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isCreatingCollection, setIsCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [createCollectionError, setCreateCollectionError] = useState<string | null>(null);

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

  function handleSelect(view: VocabularyLibraryView) {
    onSelectScope({ kind: "system", view });
    setIsOpen(false);
  }

  function handleSelectCollection(collectionId: string) {
    onSelectScope({ kind: "collection", collectionId });
    setIsOpen(false);
  }

  function handleCancelCreateCollection() {
    setIsCreatingCollection(false);
    setNewCollectionName("");
    setCreateCollectionError(null);
  }

  function handleCreateCollection() {
    const result = onCreateCollection(newCollectionName);
    if (!result.ok) {
      setCreateCollectionError(formatVocabularyCollectionNameError(result.error));
      return;
    }
    // Owner-locked: successful creation makes the Collection available
    // immediately — activating it as the current scope is what makes
    // "immediately available" visible, including its truthful empty state.
    onSelectScope({ kind: "collection", collectionId: result.collection.id });
    setNewCollectionName("");
    setCreateCollectionError(null);
    setIsCreatingCollection(false);
    setIsOpen(false);
  }

  const activeSystemItem =
    activeScope.kind === "system"
      ? (NAV_ITEMS.find((item) => item.view === activeScope.view) ?? NAV_ITEMS[0])
      : null;

  const triggerIcon = activeSystemItem?.icon ?? "🗂️";
  // Folder Hierarchy Phase 3 (final navigation semantics): this component
  // is the compact/mobile TOP-LEVEL nav, and its folder rows are root-only
  // — so its trigger must represent the active ROOT BRANCH, never the
  // exact nested folder (that's answered separately by the mobile Up
  // control + VocabularyCollectionHeader, deliberately not duplicated
  // here). Resolved by looking `activeRootAncestorId` up in the SAME
  // root-only `collections` list this component already renders as rows
  // — reusing that one truth, never a second independent ancestry
  // algorithm. Falls back to `activeCollectionForDisplay` (the active
  // Collection's own name, full-depth) only when that lookup fails —
  // which happens only when the ancestor chain is corrupted
  // (getVocabularyCollectionRootAncestorId returns null) — an honest
  // display-only fallback, never a fabricated root and never a false
  // "Tất cả" for a real, still-valid active Collection.
  const activeRootCollectionForDisplay =
    activeScope.kind === "collection"
      ? (collections.find((c) => c.id === activeRootAncestorId) ?? null)
      : null;
  const triggerLabel =
    activeSystemItem?.label ??
    activeRootCollectionForDisplay?.name ??
    activeCollectionForDisplay?.name ??
    "Tất cả";
  const triggerCount = activeSystemItem
    ? countFor(activeSystemItem.view)
    : (activeRootCollectionForDisplay?.resolvedMemberCount ??
      activeCollectionForDisplay?.resolvedMemberCount ??
      null);

  function renderCollectionsSection(itemRoundedClass: string) {
    return (
      <>
        <div className="px-3 pt-3 pb-1 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
            Bộ từ của tôi
          </span>
          {/* Folder Hierarchy Phase 5 — deliberately a secondary text
              button, not an icon, and not visually competing with
              "+ Tạo bộ" below: Organization Manager is a GLOBAL, low-
              frequency structural surface, not another everyday create
              action. Also closes the mobile compact dropdown itself
              (`setIsOpen(false)`, the same call every other action in this
              dropdown — handleSelect/handleSelectCollection/
              handleCreateCollection — already makes on selection) so the
              dropdown panel doesn't stay expanded, visibly, behind and
              after Organization Manager closes. */}
          <button
            type="button"
            onClick={() => {
              onOpenOrganizationManager();
              setIsOpen(false);
            }}
            className="text-[11px] font-semibold text-slate-400 hover:text-cyan-700 transition-colors whitespace-nowrap"
          >
            Quản lý thư mục
          </button>
        </div>

        {collections.map((collection) => {
          // Folder Hierarchy Phase 3: comparing against the ROOT ancestor
          // (not activeScope.collectionId directly) is a strict
          // generalization, not a behavior change — activeRootAncestorId
          // already equals activeScope.collectionId whenever the active
          // scope IS itself a root (a root's own path is just itself), so
          // this one comparison correctly keeps today's exact-root-match
          // highlighting AND highlights the correct root while a
          // descendant folder is active.
          const isActive =
            activeScope.kind === "collection" && activeRootAncestorId === collection.id;

          return (
            <button
              key={collection.id}
              type="button"
              onClick={() => handleSelectCollection(collection.id)}
              aria-current={isActive ? "true" : undefined}
              className={`flex items-center justify-between gap-3 px-3 py-2.5 ${itemRoundedClass} text-sm font-semibold whitespace-nowrap text-left transition-colors ${
                isActive ? "bg-cyan-700 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span className="truncate">{collection.name}</span>
              <span
                className={`text-xs font-bold shrink-0 ${
                  isActive ? "text-cyan-100" : "text-slate-400"
                }`}
              >
                {collection.resolvedMemberCount}
              </span>
            </button>
          );
        })}

        {isCreatingCollection ? (
          <div className="px-3 py-2">
            <VocabularyCollectionCreateForm
              value={newCollectionName}
              onChange={(value) => {
                setNewCollectionName(value);
                setCreateCollectionError(null);
              }}
              onSubmit={handleCreateCollection}
              onCancel={handleCancelCreateCollection}
              error={createCollectionError}
              placeholder="Tên bộ từ"
              submitLabel="Tạo"
              inputAriaLabel="Tên bộ từ"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsCreatingCollection(true)}
            className={`flex items-center gap-2 px-3 py-2.5 ${itemRoundedClass} text-sm font-semibold text-left text-cyan-700 hover:bg-cyan-50 transition-colors`}
          >
            + Tạo bộ
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <nav
        aria-label="Điều hướng sổ từ vựng"
        className="hidden lg:flex lg:flex-col gap-1.5"
      >
        {NAV_ITEMS.map(({ view, label, icon }) => {
          const isActive = activeScope.kind === "system" && activeScope.view === view;
          const count = countFor(view);

          return (
            <button
              key={view}
              type="button"
              onClick={() => handleSelect(view)}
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

        {renderCollectionsSection("rounded-xl")}
      </nav>

      <div className="lg:hidden relative">
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-haspopup="true"
          aria-expanded={isOpen}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 shadow-sm"
        >
          <span className="flex items-center gap-2 min-w-0">
            <span aria-hidden="true">{triggerIcon}</span>
            <span className="truncate">{triggerLabel}</span>
            {triggerCount !== null && (
              <span className="text-xs font-bold text-slate-400 shrink-0">{triggerCount}</span>
            )}
          </span>
          <span aria-hidden="true" className="text-slate-400 shrink-0">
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
            <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white rounded-xl border border-slate-200 shadow-lg p-1.5 flex flex-col gap-1 max-h-[70vh] overflow-y-auto">
              {NAV_ITEMS.map(({ view, label, icon }) => {
                const isActive = activeScope.kind === "system" && activeScope.view === view;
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

              {renderCollectionsSection("rounded-lg")}
            </div>
          </>
        )}
      </div>
    </>
  );
}
