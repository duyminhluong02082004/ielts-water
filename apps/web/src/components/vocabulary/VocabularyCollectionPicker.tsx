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
  type VocabularyOrganizationManagerNode,
  type VocabularyOrganizationManagerTree,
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
  /**
   * Folder Hierarchy Phase 8 — the full corruption-safe hierarchy
   * (`buildVocabularyOrganizationManagerTree`'s own output), not a
   * flattened array. Already computed by the page for Organization
   * Manager; passed straight through here rather than re-derived, so
   * there is only ever one tree-build per render. Unsafe branches
   * (`unsafeCount`) are never rendered as rows — see the corruption
   * banner below.
   */
  collectionTree: VocabularyOrganizationManagerTree;
  title?: string;
  onClose: () => void;
  /** Tells the caller's page-level reload signal to fire, so resolved
   * counts / the active Collection's visible contents update. */
  onChanged: () => void;
};

// VOC-10 Phase 3C — the one shared picker every "add to Collection" entry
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
//
// Folder Hierarchy Phase 8 — the SAME shells/breakpoint split above are
// reused unchanged; only the folder-list content became hierarchical.
// Owner-locked: no separate mobile drill-down architecture — membership
// is many-to-many across unrelated branches, so a learner must be able
// to see every checked row at once regardless of which branch it's
// under, which a per-branch drill-down would hide.

/** Exported (not component-private) so the picker verifier can exercise
 * this EXACT function rather than a duplicated reimplementation of its
 * intersection logic — the same "tests hit the real logic" bar every
 * other verifier in this codebase already holds itself to.
 *
 * Every id in `savedVocabularyItemIds`' shared Collection membership,
 * as the INTERSECTION (never the union) across all of them — a Collection
 * only counts as checked when every currently selected item already
 * belongs to it (owner-locked, unchanged from Phase 3C). For the
 * single-item case (N=1) this is just that one item's own membership
 * set. Nested Collection ids participate exactly like root ones — this
 * reads raw membership rows, which have never had any hierarchy
 * awareness (see `VocabularyCollectionMembership`'s own shape). */
export function computeCheckedCollectionIds(savedVocabularyItemIds: string[]): Set<string> {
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
}

/** Exported for the same testability reason as `computeCheckedCollectionIds`
 * above. Folder Hierarchy Phase 8 — every SAFE ancestor of every currently
 * checked Collection, so the initial render reveals each checked nested
 * row rather than leaving it hidden under a collapsed parent. Walks
 * `parentId` through `collectionTree.nodesById` (the same safe-tree
 * lookup Organization Manager already trusts) — a checked id that isn't
 * in the safe tree at all (unsafe/corrupted, or stale) simply contributes
 * no ancestors, never a guessed expansion path. This only EXPANDS rows;
 * it never adds anything to the checked set itself — an ancestor folder
 * is revealed, not falsely marked as a member. */
export function computeExpandedAncestorIds(
  checkedCollectionIds: Set<string>,
  collectionTree: VocabularyOrganizationManagerTree,
): Set<string> {
  const expanded = new Set<string>();
  for (const collectionId of checkedCollectionIds) {
    let current = collectionTree.nodesById.get(collectionId);
    while (current && current.parentId !== null) {
      expanded.add(current.parentId);
      current = collectionTree.nodesById.get(current.parentId);
    }
  }
  return expanded;
}

export function VocabularyCollectionPicker({
  savedVocabularyItemIds,
  collectionTree,
  title,
  onClose,
  onChanged,
}: VocabularyCollectionPickerProps) {
  // VOC-10 Phase 3C: "checked" is the INTERSECTION of memberships across
  // every selected item, not the union (see computeCheckedCollectionIds's
  // own doc comment). Kept in local state afterward so each toggle
  // reflects instantly without waiting on the parent's own reload to
  // flow back down as new props.
  const [checkedCollectionIds, setCheckedCollectionIds] = useState<Set<string>>(() =>
    computeCheckedCollectionIds(savedVocabularyItemIds),
  );

  // Folder Hierarchy Phase 8 — session-local only (never persisted): root
  // folders are always visible; every ordinary branch starts collapsed
  // EXCEPT the ancestor chain of any already-checked nested Collection,
  // which starts expanded so the learner immediately sees where this
  // item/selection already lives rather than having to blind-expand
  // every branch to find it.
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(() =>
    computeExpandedAncestorIds(computeCheckedCollectionIds(savedVocabularyItemIds), collectionTree),
  );

  const [isCreating, setIsCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  // Folder Hierarchy Phase 8 — this component can remain MOUNTED across a
  // different vocabulary-item/selection becoming the target (desktop's
  // anchored panel doesn't block clicking a different card while open,
  // unlike mobile's full-screen overlay) — every piece of local state
  // above is keyed to a SPECIFIC selection, so it must reset the instant
  // that selection's identity changes, never silently carry a previous
  // item's checked/expanded/create-form state onto a new one. Mirrors
  // VocabularyCollectionHeader's own "adjust state during render"
  // resync (`syncedCollectionId`) — not a useEffect, per this codebase's
  // established pattern for exactly this class of problem. Joining with
  // "," is a safe, stable key: real ids never contain a comma
  // (`createDefaultLocalIdFactory`).
  const selectionKey = savedVocabularyItemIds.join(",");
  const [syncedSelectionKey, setSyncedSelectionKey] = useState(selectionKey);
  if (selectionKey !== syncedSelectionKey) {
    setSyncedSelectionKey(selectionKey);
    const freshChecked = computeCheckedCollectionIds(savedVocabularyItemIds);
    setCheckedCollectionIds(freshChecked);
    setExpandedFolderIds(computeExpandedAncestorIds(freshChecked, collectionTree));
    setIsCreating(false);
    setNewName("");
    setCreateError(null);
  }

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
  //
  // Folder Hierarchy Phase 8 — `addItemToCollection` now returns
  // `boolean`. Every add call in one `handleToggle` invocation targets
  // the SAME `collectionId`, and Collection existence can only change
  // between separate top-level calls (not mid-loop, since this handler
  // body runs synchronously), so either every add in the loop succeeds
  // or every one fails uniformly — there is no genuine per-item partial
  // outcome to reconcile. If the Collection has vanished (deleted via
  // Organization Manager, possibly in another tab, while this picker
  // stayed open), the row must NOT be optimistically marked checked —
  // `onChanged()` still fires either way, which reloads the page's own
  // `collectionTree` and, on this component's next render, naturally
  // stops rendering the now-gone row (the tree walk below is driven by
  // the fresh prop on every render, not by any state that needs manual
  // invalidation) — no extra effect required.
  function handleToggle(collectionId: string, isChecked: boolean) {
    if (isChecked) {
      let everyAddSucceeded = true;
      for (const savedVocabularyItemId of savedVocabularyItemIds) {
        const succeeded = addItemToCollection(collectionId, savedVocabularyItemId);
        if (!succeeded) everyAddSucceeded = false;
      }
      if (everyAddSucceeded) {
        setCheckedCollectionIds((prev) => new Set(prev).add(collectionId));
      }
      onChanged();
      return;
    }

    for (const savedVocabularyItemId of savedVocabularyItemIds) {
      removeItemFromCollection(collectionId, savedVocabularyItemId);
    }
    setCheckedCollectionIds((prev) => {
      const next = new Set(prev);
      next.delete(collectionId);
      return next;
    });
    onChanged();
  }

  function toggleExpanded(collectionId: string) {
    setExpandedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(collectionId)) next.delete(collectionId);
      else next.add(collectionId);
      return next;
    });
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
    // Folder Hierarchy Phase 8 (owner-locked): root-only, unchanged —
    // no parent choice is ever offered here. The just-created Collection
    // is guaranteed to exist for the adds below (minted in this same
    // synchronous call), so the new boolean result needs no handling.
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

  // Folder Hierarchy Phase 8 — one row + (if expanded) its own children,
  // recursively. `depth` only drives indentation; membership/expansion
  // truth both come from the same flat Sets used at every depth, so a
  // parent and child row are always independent (checking/unchecking one
  // never touches the other — no cascade exists anywhere in this
  // function). Leaf folders (`directChildCount === 0`) render an inert
  // spacer instead of a disclosure button, never a fake/disabled one.
  function renderNode(node: VocabularyOrganizationManagerNode, depth: number) {
    const isChecked = checkedCollectionIds.has(node.id);
    // Disabled only once: a bulk (N>1) selection that's already fully in
    // this Collection. Disabling (not just ignoring the click) makes
    // "you can't un-add these here" visible rather than a silent no-op —
    // bulk removal has its own unambiguous action elsewhere. Unchanged
    // at every depth — hierarchy has no special-case here.
    const isLockedChecked = isBulkSelection && isChecked;
    const hasChildren = node.directChildCount > 0;
    const isExpanded = expandedFolderIds.has(node.id);
    const children = collectionTree.childrenByParentId.get(node.id) ?? [];

    return (
      <li key={node.id}>
        <div
          className="flex items-center gap-1 py-1.5 rounded-lg hover:bg-slate-50"
          style={{ paddingLeft: `${depth * 16 + 4}px` }}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={() => toggleExpanded(node.id)}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded ? `Thu gọn thư mục ${node.name}` : `Mở thư mục ${node.name}`
              }
              className="w-5 h-5 shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-600 rounded"
            >
              {isExpanded ? "▾" : "▸"}
            </button>
          ) : (
            <span className="w-5 h-5 shrink-0" aria-hidden="true" />
          )}
          <label
            className={`flex items-center gap-2 flex-1 min-w-0 px-1 text-sm text-slate-700 ${
              isLockedChecked ? "cursor-not-allowed opacity-70" : "cursor-pointer"
            }`}
            title={isLockedChecked ? "Dùng \"Xóa khỏi bộ từ\" để bỏ hàng loạt" : undefined}
          >
            <input
              type="checkbox"
              checked={isChecked}
              disabled={isLockedChecked}
              onChange={(event) => handleToggle(node.id, event.target.checked)}
              className="rounded border-slate-300 text-cyan-700 focus:ring-cyan-600 disabled:cursor-not-allowed shrink-0"
            />
            <span className="flex-1 truncate">{node.name}</span>
            <span className="text-xs text-slate-400 shrink-0">{node.resolvedMemberCount}</span>
          </label>
        </div>
        {hasChildren && isExpanded && (
          <ul className="space-y-0.5">{children.map((child) => renderNode(child, depth + 1))}</ul>
        )}
      </li>
    );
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

      {/* Folder Hierarchy Phase 8 — reuses Organization Manager's own
          exact copy for structural-corruption visibility, rather than
          inventing a second wording for the same concept. Unsafe
          branches are never rendered as rows below, with or without this
          banner showing. */}
      {collectionTree.unsafeCount > 0 && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1 mb-2">
          Có {collectionTree.unsafeCount} thư mục có cấu trúc bị lỗi nên chưa thể hiển thị.
        </p>
      )}

      {collectionTree.safeRoots.length === 0 && !isCreating ? (
        <p className="text-xs text-slate-500 mb-2">
          {collectionTree.unsafeCount > 0
            ? "Không có bộ từ an toàn nào để hiển thị."
            : "Bạn chưa có bộ từ nào."}
        </p>
      ) : (
        <ul className="max-h-56 overflow-y-auto space-y-0.5 mb-2">
          {collectionTree.safeRoots.map((root) => renderNode(root, 0))}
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
