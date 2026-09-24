"use client";

import { useState } from "react";
import { VocabularyCollectionPicker } from "./VocabularyCollectionPicker";
import type { VocabularyOrganizationManagerTree } from "../../lib/vocabulary/vocabularyData";

type VocabularyBulkActionsPanelProps = {
  selectedIds: Set<string>;
  /** Folder Hierarchy Phase 8 — the full corruption-safe hierarchy,
   * threaded straight through to the picker below; this component never
   * reads it directly itself. */
  collectionTree: VocabularyOrganizationManagerTree;
  /** Non-null only when the active scope is itself a Collection — this
   * is what makes "Xóa khỏi bộ từ" unambiguous, and it disappears
   * entirely for any system view. */
  activeCollectionId: string | null;
  onCollectionsChanged: () => void;
  onBulkRemoveFromActiveCollection: () => void;
  onBulkDeleteSelected: () => void;
  /** "Bỏ chọn" — clears the selection, keeps multi-select mode active. */
  onClearSelection: () => void;
  /** "Thoát chọn nhiều" — clears the selection AND leaves multi-select
   * mode, returning cards to normal single-item interaction. */
  onExitMultiSelect: () => void;
  className?: string;
};

// VOC-10 Phase 3C — the right rail's third contextual state (alongside
// the existing no-selection review preview and one-selection inspector,
// never coexisting with either). Deliberately a thin presentation layer:
// bulk Add reuses the Phase-3B VocabularyCollectionPicker unchanged
// (it was built to take an array of ids specifically for this reuse —
// see its own doc comment); bulk Remove/Delete are single callback props
// the page implements once, so the actual mutation + cascade logic lives
// in exactly one place rather than being duplicated between this panel
// and its mobile/tablet compact-bar counterpart
// (VocabularyBulkActionsCompactBar).
export function VocabularyBulkActionsPanel({
  selectedIds,
  collectionTree,
  activeCollectionId,
  onCollectionsChanged,
  onBulkRemoveFromActiveCollection,
  onBulkDeleteSelected,
  onClearSelection,
  onExitMultiSelect,
  className = "",
}: VocabularyBulkActionsPanelProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const count = selectedIds.size;
  const hasSelection = count > 0;

  function handleConfirmDelete() {
    onBulkDeleteSelected();
    setIsConfirmingDelete(false);
  }

  return (
    <aside
      className={`bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm lg:sticky lg:top-6 ${className}`}
    >
      <h2 className="text-sm font-bold uppercase tracking-wide text-indigo-800 mb-3">
        Chọn nhiều
      </h2>

      <p className="text-sm font-semibold text-slate-800 mb-4">
        {hasSelection ? `${count} từ đã chọn` : "Chưa chọn từ nào"}
      </p>

      <div className="space-y-2 mb-4">
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsPickerOpen((open) => !open)}
            disabled={!hasSelection}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold bg-cyan-700 hover:bg-cyan-800 text-white disabled:bg-slate-100 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
          >
            Thêm vào bộ từ
          </button>
          {isPickerOpen && hasSelection && (
            <VocabularyCollectionPicker
              savedVocabularyItemIds={Array.from(selectedIds)}
              collectionTree={collectionTree}
              title={`Thêm ${count} từ vào bộ từ`}
              onClose={() => setIsPickerOpen(false)}
              onChanged={onCollectionsChanged}
            />
          )}
        </div>

        {activeCollectionId && (
          <button
            type="button"
            onClick={onBulkRemoveFromActiveCollection}
            disabled={!hasSelection}
            className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
          >
            Xóa khỏi bộ từ
          </button>
        )}

        {isConfirmingDelete ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-xs text-red-700 font-semibold mb-2">
              Xóa {count} từ đã chọn? Không thể hoàn tác.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="flex-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors"
              >
                Xóa {count} từ
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Hủy
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsConfirmingDelete(true)}
            disabled={!hasSelection}
            className="w-full px-3 py-2.5 rounded-xl text-sm font-semibold border border-red-200 text-red-600 hover:bg-red-50 disabled:text-slate-300 disabled:border-slate-200 disabled:cursor-not-allowed transition-colors"
          >
            {hasSelection ? `Xóa ${count} từ` : "Xóa từ đã chọn"}
          </button>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
        <button
          type="button"
          onClick={onClearSelection}
          disabled={!hasSelection}
          className="font-semibold text-slate-500 hover:text-cyan-700 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors"
        >
          Bỏ chọn
        </button>
        <button
          type="button"
          onClick={onExitMultiSelect}
          className="font-semibold text-slate-500 hover:text-red-600 transition-colors"
        >
          Thoát chọn nhiều
        </button>
      </div>
    </aside>
  );
}
