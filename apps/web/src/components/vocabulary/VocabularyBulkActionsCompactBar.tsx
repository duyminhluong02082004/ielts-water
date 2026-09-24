"use client";

import { useState } from "react";
import { VocabularyCollectionPicker } from "./VocabularyCollectionPicker";
import type { VocabularyOrganizationManagerTree } from "../../lib/vocabulary/vocabularyData";

type VocabularyBulkActionsCompactBarProps = {
  selectedIds: Set<string>;
  /** Folder Hierarchy Phase 8 — the full corruption-safe hierarchy,
   * threaded straight through to the picker below. */
  collectionTree: VocabularyOrganizationManagerTree;
  activeCollectionId: string | null;
  onCollectionsChanged: () => void;
  onBulkRemoveFromActiveCollection: () => void;
  onBulkDeleteSelected: () => void;
  onClearSelection: () => void;
  onExitMultiSelect: () => void;
};

// VOC-10 Phase 3C — the mobile/tablet counterpart to
// VocabularyBulkActionsPanel, occupying the same compact-bar slot
// VocabularyReviewCompactBar already uses below lg (the two are mutually
// exclusive there, same as the desktop rail's own three mutually
// exclusive states). Same "reuse the existing compact contextual action
// area rather than invent a second mobile toolbar system" instruction
// this phase is scoped to — full responsive polish is Phase 3D; this is
// deliberately usable-not-polished, condensed onto one wrapping row
// instead of the rail's spacious vertical layout.
export function VocabularyBulkActionsCompactBar({
  selectedIds,
  collectionTree,
  activeCollectionId,
  onCollectionsChanged,
  onBulkRemoveFromActiveCollection,
  onBulkDeleteSelected,
  onClearSelection,
  onExitMultiSelect,
}: VocabularyBulkActionsCompactBarProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const count = selectedIds.size;
  const hasSelection = count > 0;

  function handleConfirmDelete() {
    onBulkDeleteSelected();
    setIsConfirmingDelete(false);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2">
        {/* VOC-10 Phase 3D — same min-w-0 + flex-wrap fix as
            VocabularyReviewCompactBar's sibling text (see that component's
            own doc comment): without min-w-0 a flex child can't shrink
            below its content width, so `truncate` never gets a chance to
            apply; flex-wrap means a large selection count ("12 từ đã
            chọn") wraps the "Thoát chọn nhiều" button to its own line
            instead of squeezing this label into an ellipsis. */}
        <p className="text-sm font-semibold text-slate-800 truncate min-w-0">
          {hasSelection ? `${count} từ đã chọn` : "Chưa chọn từ nào"}
        </p>
        <button
          type="button"
          onClick={onExitMultiSelect}
          className="text-xs font-semibold text-slate-500 hover:text-red-600 shrink-0 transition-colors"
        >
          Thoát chọn nhiều
        </button>
      </div>

      {isConfirmingDelete ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-2">
          <p className="text-xs text-red-700 font-semibold mb-1.5">
            Xóa {count} từ đã chọn?
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="flex-1 px-2 py-1 rounded text-xs font-bold bg-red-600 hover:bg-red-700 text-white transition-colors"
            >
              Xóa
            </button>
            <button
              type="button"
              onClick={() => setIsConfirmingDelete(false)}
              className="px-2 py-1 rounded text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsPickerOpen((open) => !open)}
              disabled={!hasSelection}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-cyan-700 hover:bg-cyan-800 text-white disabled:bg-slate-100 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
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
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 disabled:text-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              Xóa khỏi bộ từ
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsConfirmingDelete(true)}
            disabled={!hasSelection}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-red-200 text-red-600 disabled:text-slate-300 disabled:border-slate-200 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            Xóa
          </button>

          <button
            type="button"
            onClick={onClearSelection}
            disabled={!hasSelection}
            className="text-xs font-semibold text-slate-500 hover:text-cyan-700 disabled:text-slate-300 disabled:cursor-not-allowed ml-auto transition-colors"
          >
            Bỏ chọn
          </button>
        </div>
      )}
    </div>
  );
}
