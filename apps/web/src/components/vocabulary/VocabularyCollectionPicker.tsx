"use client";

import { useState } from "react";
import {
  addItemToCollection,
  createVocabularyCollection,
  listMembershipsForItem,
  removeItemFromCollection,
} from "../../storage/reading-study/vocabularyCollectionStorage";
import {
  formatVocabularyCollectionNameError,
  type VocabularyCollectionWithResolvedCount,
} from "../../lib/vocabulary/vocabularyData";

type VocabularyCollectionPickerProps = {
  /**
   * VOC-10 Phase 3B always passes exactly one id (the single-item
   * inspector flow). Array-shaped from the start, not a later rewrite,
   * so Phase 3C's bulk "Add to Collection" can reuse this component
   * unchanged for N selected items — every add/remove loop below already
   * iterates this array rather than assuming a single value.
   */
  savedVocabularyItemIds: string[];
  /** Already resolved-count-computed by the caller — same data the nav
   * already has loaded, passed down rather than re-read here. */
  collections: VocabularyCollectionWithResolvedCount[];
  title?: string;
  onClose: () => void;
  /** Tells the caller's page-level reload signal to fire, so resolved
   * counts / the active Collection's visible contents update. */
  onChanged: () => void;
};

// VOC-10 Phase 3B — the one shared picker every "add to Collection" entry
// point uses: the single-item inspector now, Phase 3C's bulk actions
// later. Responsive shape (owner-approved, both reusing existing
// conventions rather than a new one): an anchored panel + backdrop-to-
// close on desktop/tablet (the same shape VocabularyLibraryNav's own
// compact dropdown already uses), a full modal-backdrop overlay on
// mobile (the same convention VocabularyItemInspector's own mobile
// overlay and VocabularyReviewQueueModal already use). Both variants stay
// mounted at once, CSS-toggled by breakpoint — the same dual-mount
// pattern already proven safe elsewhere on this page (unlike the rail/
// inspector, this component is never `position:sticky`, so it doesn't
// carry Phase 2C's sticky-containing-block risk).
export function VocabularyCollectionPicker({
  savedVocabularyItemIds,
  collections,
  title,
  onClose,
  onChanged,
}: VocabularyCollectionPickerProps) {
  // VOC-10 Phase 3C: "checked" is the INTERSECTION of memberships across
  // every selected item, not the union — a Collection only shows checked
  // when ALL currently selected items already belong to it (owner-
  // locked: "if all selected items already belong to a Collection, it
  // may render as checked... if some or none belong, the row may remain
  // an available Add action" — never a tri-state/partial indicator).
  // For Phase 3B's single-item case, intersection and union are the same
  // computation, so this is a strict generalization, not a behavior
  // change for N=1. Kept in local state afterward so each toggle
  // reflects instantly without waiting on the parent's own reload to
  // flow back down as new props.
  const [checkedCollectionIds, setCheckedCollectionIds] = useState<Set<string>>(() => {
    let intersection: Set<string> | null = null;
    for (const savedVocabularyItemId of savedVocabularyItemIds) {
      const idsForThisItem = new Set(
        listMembershipsForItem(savedVocabularyItemId).map((m) => m.collectionId),
      );
      if (intersection === null) {
        intersection = idsForThisItem;
      } else {
        const previousIntersection: Set<string> = intersection;
        intersection = new Set(
          [...previousIntersection].filter((id) => idsForThisItem.has(id)),
        );
      }
    }
    return intersection ?? new Set<string>();
  });

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const isBulkSelection = savedVocabularyItemIds.length > 1;

  // VOC-10 Phase 3C: checking a row means "ensure every selected item
  // belongs to this Collection" — always additive. For a bulk (N>1)
  // selection, this handler is only ever invoked with isChecked=true:
  // the checkbox itself is `disabled` once fully checked (see the JSX
  // below), so unchecking never reaches here for N>1 — bulk removal is
  // a separate, unambiguous action ("Xóa khỏi bộ từ" in the bulk panel),
  // never this checkbox going from checked to unchecked. For the
  // single-item case (N=1), this is unchanged from Phase 3B: a true
  // toggle, checking adds, unchecking removes.
  function handleToggle(collectionId: string, isChecked: boolean) {
    for (const savedVocabularyItemId of savedVocabularyItemIds) {
      if (isChecked) {
        addItemToCollection(collectionId, savedVocabularyItemId);
      } else {
        removeItemFromCollection(collectionId, savedVocabularyItemId);
      }
    }
    setCheckedCollectionIds((prev) => {
      const next = new Set(prev);
      if (isChecked) next.add(collectionId);
      else next.delete(collectionId);
      return next;
    });
    onChanged();
  }

  function handleCreate() {
    const result = createVocabularyCollection(newName);
    if (!result.ok) {
      setCreateError(formatVocabularyCollectionNameError(result.error));
      return;
    }

    // Owner-locked: create-from-picker is one flow — the new Collection
    // immediately gains the current selection as members, not an empty
    // Collection the learner has to go add things to separately.
    for (const savedVocabularyItemId of savedVocabularyItemIds) {
      addItemToCollection(result.collection.id, savedVocabularyItemId);
    }
    setCheckedCollectionIds((prev) => new Set(prev).add(result.collection.id));
    setNewName("");
    setCreateError(null);
    setIsCreating(false);
    onChanged();
  }

  function handleCancelCreate() {
    setIsCreating(false);
    setNewName("");
    setCreateError(null);
  }

  const panelContent = (
    <div className="bg-white rounded-xl border border-slate-200 shadow-lg p-3 w-72 max-w-full">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 truncate">
          {title ?? "Thêm vào bộ từ"}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="text-slate-400 hover:text-slate-600 w-5 h-5 rounded-full hover:bg-slate-100 transition-colors shrink-0"
        >
          ✕
        </button>
      </div>

      {collections.length === 0 && !isCreating ? (
        <p className="text-xs text-slate-500 mb-2">Bạn chưa có bộ từ nào.</p>
      ) : (
        <ul className="max-h-56 overflow-y-auto space-y-0.5 mb-2">
          {collections.map((collection) => {
            const isChecked = checkedCollectionIds.has(collection.id);
            // Disabled only once: a bulk (N>1) selection that's already
            // fully in this Collection. Disabling (not just ignoring
            // the click) makes "you can't un-add these here" visible
            // rather than a silent no-op — bulk removal has its own
            // unambiguous action elsewhere.
            const isLockedChecked = isBulkSelection && isChecked;

            return (
              <li key={collection.id}>
                <label
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm text-slate-700 ${
                    isLockedChecked ? "cursor-not-allowed opacity-70" : "hover:bg-slate-50 cursor-pointer"
                  }`}
                  title={isLockedChecked ? "Dùng \"Xóa khỏi bộ từ\" để bỏ hàng loạt" : undefined}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={isLockedChecked}
                    onChange={(event) => handleToggle(collection.id, event.target.checked)}
                    className="rounded border-slate-300 text-cyan-700 focus:ring-cyan-600 disabled:cursor-not-allowed"
                  />
                  <span className="flex-1 truncate">{collection.name}</span>
                  <span className="text-xs text-slate-400 shrink-0">
                    {collection.resolvedMemberCount}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {isCreating ? (
        <div className="border-t border-slate-100 pt-2 mt-1">
          <input
            type="text"
            autoFocus
            value={newName}
            onChange={(event) => {
              setNewName(event.target.value);
              setCreateError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleCreate();
              if (event.key === "Escape") handleCancelCreate();
            }}
            placeholder="Tên bộ từ mới"
            className="w-full text-sm px-2 py-1.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-cyan-600"
          />
          {createError && <p className="text-xs text-red-600 mt-1">{createError}</p>}
          <div className="flex justify-end gap-2 mt-1.5">
            <button
              type="button"
              onClick={handleCancelCreate}
              className="text-xs px-2 py-1 text-slate-600 hover:bg-slate-100 rounded"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleCreate}
              className="text-xs px-3 py-1 bg-cyan-700 text-white rounded font-medium hover:bg-cyan-800"
            >
              Tạo &amp; thêm
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsCreating(true)}
          className="w-full text-left text-sm font-semibold text-cyan-700 hover:bg-cyan-50 px-2 py-1.5 rounded-lg border-t border-slate-100 pt-2 mt-1"
        >
          + Tạo bộ mới
        </button>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop/tablet: anchored panel. Requires the caller to wrap its
          trigger button + this component in a `relative`-positioned
          element — this component only supplies the absolutely-
          positioned panel itself, never its own trigger, so it stays
          reusable from any trigger context (inspector now, bulk-actions
          rail in Phase 3C later). */}
      <div className="hidden sm:block absolute right-0 z-40 mt-1.5">
        <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
        <div className="relative z-40">{panelContent}</div>
      </div>

      {/* Mobile: modal/overlay, same backdrop convention as
          VocabularyItemInspector's own mobile overlay — z-[60] so it
          stacks above that overlay's z-50 when opened from within it. */}
      <div
        className="sm:hidden fixed inset-0 z-[60] bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-3"
        role="dialog"
        aria-modal="true"
        aria-label={title ?? "Thêm vào bộ từ"}
      >
        <div className="w-full max-w-md">{panelContent}</div>
      </div>
    </>
  );
}
