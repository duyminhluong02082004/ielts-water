"use client";

import { useEffect, useState } from "react";
import type { VocabularyLibraryScope } from "./VocabularyLibraryNav";
import {
  formatVocabularyCollectionMoveError,
  formatVocabularyCollectionNameError,
  getVocabularyCollectionDepth,
  getVocabularyCollectionPath,
  type VocabularyOrganizationManagerTree,
} from "../../lib/vocabulary/vocabularyData";
import { MAX_VOCABULARY_FOLDER_DEPTH } from "../../lib/vocabulary/folderTree";
import {
  createVocabularyCollection,
  deleteVocabularyCollection,
  moveVocabularyCollection,
  renameVocabularyCollection,
} from "../../storage/reading-study/vocabularyCollectionStorage";
import { VocabularyOrganizationManagerDesktop } from "./VocabularyOrganizationManagerDesktop";
import { VocabularyOrganizationManagerMobile } from "./VocabularyOrganizationManagerMobile";

/**
 * Vocabulary Folder Hierarchy Phase 5 — the one local, ephemeral shape
 * every inline Create/Rename/Delete-confirm interaction inside Organization
 * Manager shares — exactly one active at a time, mirroring
 * `VocabularyCollectionHeader`'s existing "only one of rename/delete-
 * confirm/create-child active at once" convention. Owned by the Manager
 * parent (never lifted to `VocabularyPage`, never persisted) so a single
 * Escape handler can decide "cancel this form" vs "close Manager" without
 * two listeners racing over the same keydown event.
 */
export type VocabularyOrganizationManagerFormState =
  | { kind: "none" }
  | { kind: "createRoot"; value: string; error: string | null }
  | { kind: "createChild"; parentId: string; value: string; error: string | null }
  | { kind: "rename"; targetId: string; value: string; error: string | null }
  | { kind: "deleteConfirm"; targetId: string; error: string | null }
  /** Folder Hierarchy Phase 6 — Move destination selection. `sourceId` is
   * the folder being moved (its Manager selection is never overwritten by
   * destination browsing). `hasCandidate`/`candidateParentId` are kept as
   * a PAIR rather than `candidateParentId: string | null` alone, because
   * `null` is itself a real, meaningful candidate (root) — a flag
   * distinct from the value is the only way to represent "nothing chosen
   * yet" without an unsafe sentinel string. Desktop uses both fields (a
   * two-step choose-then-confirm flow); mobile's one-tap-per-screen
   * commit never calls the "choose" step at all, going straight to
   * confirm with an explicit candidate id — both ultimately produce the
   * exact same `moveVocabularyCollection(sourceId, candidateParentId)`
   * call (owner-locked semantic parity). */
  | {
      kind: "moveDestination";
      sourceId: string;
      hasCandidate: boolean;
      candidateParentId: string | null;
      error: string | null;
    };

const HAS_CHILD_FOLDERS_REFUSAL_COPY =
  "Không thể xóa thư mục này vì vẫn còn thư mục con. Hãy di chuyển hoặc xóa các thư mục con trước.";

type VocabularyOrganizationManagerProps = {
  /** Full-depth, corruption-safe grouped tree — computed by `VocabularyPage`
   * (the same "page computes, this component only renders" convention
   * `collectionsWithCounts`/`rootCollectionsWithCounts` already use),
   * refreshed automatically whenever `onCollectionsChanged` fires and the
   * page's own `membershipVersion` bumps. */
  tree: VocabularyOrganizationManagerTree;
  /** The BACKGROUND Vocabulary Library's current navigation scope — read
   * ONLY once, at mount, to derive Manager's initial selection/expansion
   * (see the lazy `useState` initializers below). Never written to by
   * Manager directly; the only bridge back to it is `onOpenFolderInLibrary`. */
  activeScope: VocabularyLibraryScope;
  onClose: () => void;
  /** The ONLY normal path from Manager selection to the Library's real
   * navigation state — calls the page's existing Collection-scope
   * navigation for `collectionId`, then closes Manager. Plain folder
   * selection/expand/disclosure clicks inside Manager never call this. */
  onOpenFolderInLibrary: (collectionId: string) => void;
  /** "Please reload Collections" — the same signal every existing
   * Collection mutation on this page already fires (create/rename/delete
   * a Collection, add/remove a membership). Bumps the page's own
   * `membershipVersion`, which recomputes `tree` above. */
  onCollectionsChanged: () => void;
  /** Fired ONLY after a successful Manager delete, carrying the deleted
   * folder's own pre-delete `parentId` (captured before the delete call,
   * never rediscovered afterward — the row no longer exists to query).
   * The page decides whether this touches `activeScope` at all: ONLY when
   * `deletedId` equals the page's own current `activeScope.collectionId`
   * does it apply the existing Phase-4 deleted-active-folder navigation
   * (root -> Tất cả, nested -> immediate parent). An unrelated Manager
   * delete must never move `activeScope` — this conditional lives on the
   * page, not here, so Manager itself never needs to know what the
   * background scope currently is beyond the one-time read above. */
  onCollectionDeleted: (deletedId: string, deletedParentId: string | null) => void;
};

/**
 * Vocabulary Folder Hierarchy Phase 5 — Organization Manager. A GLOBAL
 * folder-structure surface, structurally separate from the ordinary
 * Library (no VocabularyCard grids, no word inspector, no vocabulary
 * search/filter, no review/scheduler UI — it manages folder STRUCTURE
 * only). Conditionally mounted by `VocabularyPage` (`{isOpen && <...>}`,
 * the same convention `VocabularyReviewQueueModal`/`VocabQuizModal` already
 * use there) rather than taking an `isOpen` prop — every local state hook
 * below is therefore guaranteed fresh on every open and fully discarded on
 * close, with no extra reset wiring needed.
 *
 * Owns every ephemeral management concern itself (selection, expansion,
 * inline form/confirm state) and calls collection storage directly for
 * mutations (create/rename/delete), the same "component calls storage,
 * then just signals reload" shape `VocabularyCollectionHeader` already
 * established — `VocabularyPage` is deliberately NOT a pass-through layer
 * for these calls. `VocabularyOrganizationManagerDesktop` and
 * `VocabularyOrganizationManagerMobile` are both always mounted
 * (CSS-toggled by breakpoint, the same dual-mount convention
 * `VocabularyLibraryNav`/`VocabularyFolderBreadcrumb` already use) and are
 * purely presentational — this component is their one shared source of
 * truth, so desktop's `selectedCollectionId` and mobile's "current drill
 * screen" can never drift apart: they are the exact same state.
 */
export function VocabularyOrganizationManager({
  tree,
  activeScope,
  onClose,
  onOpenFolderInLibrary,
  onCollectionsChanged,
  onCollectionDeleted,
}: VocabularyOrganizationManagerProps) {
  // Folder Hierarchy Phase 5 — the ONE shared concept behind both desktop's
  // "selected tree row" and mobile's "current drill screen" (owner-locked:
  // they are the same underlying state, not two states kept in sync).
  // `null` means "nothing selected" (desktop) / "root list screen" (mobile).
  // Initialized ONCE from the background activeScope at mount — never
  // re-derived while Manager stays open, so it survives selection changes,
  // rename, and create exactly as required.
  const [selectedCollectionId, setSelectedCollectionId] = useState<string | null>(() =>
    activeScope.kind === "collection" ? activeScope.collectionId : null,
  );

  // Desktop-only disclosure state. Initialized to exactly the ancestor
  // path of the initial selection (never the target itself, never every
  // root) so the initially-selected row is visible without a fully
  // expanded tree.
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    if (activeScope.kind !== "collection") return new Set();
    const path = getVocabularyCollectionPath(activeScope.collectionId);
    if (!path) return new Set();
    return new Set(path.slice(0, -1).map((ancestor) => ancestor.id));
  });

  const [formState, setFormState] = useState<VocabularyOrganizationManagerFormState>({
    kind: "none",
  });

  // Escape is form-first (owner-locked): if a one-field Create/Rename form
  // or the two-step delete confirm is active, Escape cancels THAT only —
  // the same keydown event must never also close Manager. Only when no
  // local form/confirm is active does Escape close Manager. One listener,
  // one decision, so the two outcomes can never race against each other.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (formState.kind !== "none") {
        setFormState({ kind: "none" });
        return;
      }
      onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [formState, onClose]);

  // Folder Hierarchy Phase 6 — Move self-heal: if Move mode is active but
  // its own source no longer resolves in the (possibly just-reloaded) safe
  // tree, exit Move mode and clear the now-dangling selection — the same
  // fallback the storage-level `source_not_found` branch above already
  // applies, just reachable here too for the narrower case where the
  // source only stops resolving once a LATER render's fresh `tree` prop
  // arrives (e.g. a `corrupted` commit-time failure whose corruption
  // specifically affects the source's own identity, discovered only after
  // the reload it triggers). Never attempts repair — only stops pointing
  // Move mode at something that no longer safely exists. The same "adjust
  // state during render" pattern this codebase already uses elsewhere
  // (e.g. `VocabularyPage`'s own stale-`activeScope` fallback), not a
  // `useEffect`.
  if (formState.kind === "moveDestination" && !tree.nodesById.has(formState.sourceId)) {
    setFormState({ kind: "none" });
    setSelectedCollectionId(null);
  }

  const selectedNode = selectedCollectionId ? (tree.nodesById.get(selectedCollectionId) ?? null) : null;
  const selectedPath = selectedCollectionId ? getVocabularyCollectionPath(selectedCollectionId) : null;
  const selectedDepth = selectedCollectionId ? getVocabularyCollectionDepth(selectedCollectionId) : null;

  // Display-affordance only, the exact same derivation
  // `VocabularyCollectionHeader` already uses for "+ Tạo thư mục con" — the
  // actual write stays gated exclusively by `createVocabularyCollection`'s
  // own call to `validateCreateChildFolder`.
  const canCreateChild =
    selectedNode !== null && selectedDepth !== null && selectedDepth < MAX_VOCABULARY_FOLDER_DEPTH;
  const createChildDisabledReason =
    selectedNode === null
      ? null
      : selectedDepth === null
        ? "Cấu trúc thư mục bị lỗi."
        : selectedDepth >= MAX_VOCABULARY_FOLDER_DEPTH
          ? "Đã đạt độ sâu tối đa."
          : null;

  function handleSelect(id: string | null) {
    setSelectedCollectionId(id);
  }

  function handleToggleExpand(id: string) {
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Mobile Up: one level toward the root. A nested folder's parent is the
  // second-to-last path entry; a root folder's "parent" is the root list
  // screen itself (`null`).
  function handleUp() {
    if (!selectedPath || selectedPath.length === 0) return;
    const parent = selectedPath.length >= 2 ? selectedPath[selectedPath.length - 2] : null;
    setSelectedCollectionId(parent ? parent.id : null);
  }

  function handleStartCreateRoot() {
    setFormState({ kind: "createRoot", value: "", error: null });
  }

  function handleStartCreateChild(parentId: string) {
    setFormState({ kind: "createChild", parentId, value: "", error: null });
  }

  function handleStartRename(targetId: string, currentName: string) {
    setFormState({ kind: "rename", targetId, value: currentName, error: null });
  }

  function handleStartDelete(targetId: string) {
    setFormState({ kind: "deleteConfirm", targetId, error: null });
  }

  function handleCancelForm() {
    setFormState({ kind: "none" });
  }

  function handleFormValueChange(value: string) {
    setFormState((previous) => {
      if (previous.kind === "createRoot" || previous.kind === "createChild" || previous.kind === "rename") {
        return { ...previous, value, error: null };
      }
      return previous;
    });
  }

  function handleSubmitForm() {
    if (formState.kind === "createRoot") {
      const result = createVocabularyCollection(formState.value);
      if (!result.ok) {
        setFormState({ ...formState, error: formatVocabularyCollectionNameError(result.error) });
        return;
      }
      // Owner-locked: Manager selects the new root; background activeScope
      // is never touched by a Manager mutation.
      setFormState({ kind: "none" });
      setSelectedCollectionId(result.collection.id);
      onCollectionsChanged();
      return;
    }

    if (formState.kind === "createChild") {
      const result = createVocabularyCollection(formState.value, formState.parentId);
      if (!result.ok) {
        setFormState({ ...formState, error: formatVocabularyCollectionNameError(result.error) });
        return;
      }
      // Owner-locked: stay selected on the parent; ensure it's expanded so
      // the new child is immediately visible on desktop.
      const parentId = formState.parentId;
      setFormState({ kind: "none" });
      setExpandedIds((previous) => {
        if (previous.has(parentId)) return previous;
        const next = new Set(previous);
        next.add(parentId);
        return next;
      });
      onCollectionsChanged();
      return;
    }

    if (formState.kind === "rename") {
      const result = renameVocabularyCollection(formState.targetId, formState.value);
      if (!result.ok) {
        if (result.error === "not_found") {
          // The target no longer exists (e.g. deleted through another
          // means mid-edit) — nothing sensible to rename. Same "reload and
          // let things settle" fallback VocabularyCollectionHeader's own
          // identical rename flow already uses for this case.
          setFormState({ kind: "none" });
          onCollectionsChanged();
          return;
        }
        setFormState({ ...formState, error: formatVocabularyCollectionNameError(result.error) });
        return;
      }
      // Same id stays selected; expansion is untouched (rename never
      // changes parentId); background activeScope needs no action here —
      // VocabularyPage already re-resolves the same id's fresh name from
      // reloaded Collections on its own next render.
      setFormState({ kind: "none" });
      onCollectionsChanged();
      return;
    }
  }

  function handleConfirmDelete() {
    if (formState.kind !== "deleteConfirm") return;
    const targetId = formState.targetId;
    const target = tree.nodesById.get(targetId);
    if (!target) {
      setFormState({ kind: "none" });
      return;
    }

    // Captured BEFORE the delete call — the row no longer exists to query
    // afterward, per the locked contract.
    const deletedParentId = target.parentId;

    const result = deleteVocabularyCollection(targetId);
    if (!result.ok) {
      // has_child_folders — the authoritative storage refusal wins. Stay
      // on the same confirm state, remain selected/current, no navigation,
      // no recursive deletion.
      setFormState({ kind: "deleteConfirm", targetId, error: HAS_CHILD_FOLDERS_REFUSAL_COPY });
      return;
    }

    setFormState({ kind: "none" });
    setSelectedCollectionId(deletedParentId);
    setExpandedIds((previous) => {
      if (!previous.has(targetId)) return previous;
      const next = new Set(previous);
      next.delete(targetId);
      return next;
    });
    // The page decides, from its OWN activeScope, whether this touches
    // background navigation at all — see this prop's own doc comment.
    onCollectionDeleted(targetId, deletedParentId);
  }

  function handleOpenFolder() {
    if (!selectedCollectionId) return;
    onOpenFolderInLibrary(selectedCollectionId);
  }

  // Folder Hierarchy Phase 6 — Move. `sourceId` is always the currently
  // selected/current folder at the moment "Di chuyển…" is clicked; the
  // source's own Manager selection is left completely untouched by
  // entering move mode (owner-locked) — only `formState` changes.
  function handleStartMove(sourceId: string) {
    setFormState({ kind: "moveDestination", sourceId, hasCandidate: false, candidateParentId: null, error: null });
  }

  // Desktop-only: previews a candidate without committing — mobile's
  // one-tap-per-screen model never calls this, it calls
  // handleConfirmMove directly with an explicit candidate instead.
  function handleChooseMoveDestination(candidateParentId: string | null) {
    setFormState((previous) => {
      if (previous.kind !== "moveDestination") return previous;
      return { ...previous, hasCandidate: true, candidateParentId, error: null };
    });
  }

  function handleConfirmMove(candidateParentId: string | null) {
    if (formState.kind !== "moveDestination") return;
    const sourceId = formState.sourceId;
    const result = moveVocabularyCollection(sourceId, candidateParentId);

    if (!result.ok) {
      if (result.error === "source_not_found") {
        // The folder this whole move concerned no longer exists (e.g.
        // deleted through another means while the picker was open) —
        // nothing sensible left to move. Exit move mode and clear the
        // now-dangling selection, mirroring rename's identical
        // not_found fallback.
        setFormState({ kind: "none" });
        setSelectedCollectionId(null);
        onCollectionsChanged();
        return;
      }
      if (result.error === "destination_not_found") {
        // The chosen destination vanished under the picker (another tab
        // deleted it) — reload so the tree reflects reality, clear the
        // now-invalid candidate back to "chưa chọn", let the learner
        // pick again from a fresh tree.
        setFormState({
          kind: "moveDestination",
          sourceId,
          hasCandidate: false,
          candidateParentId: null,
          error: formatVocabularyCollectionMoveError(result.error),
        });
        onCollectionsChanged();
        return;
      }
      // self / descendant / depth_exceeded / duplicate / corrupted — THIS
      // call never wrote storage, but the failure itself proves something
      // ELSE about the tree may be stale (e.g. another tab is exactly why
      // depth/duplicate/corrupted just fired) — reload so the tree's own
      // eligibility decoration reflects current reality on the next
      // render, same as destination_not_found above. Stay on the same
      // candidate with the typed error shown, so the learner sees exactly
      // what they picked and why it failed; source is guaranteed to still
      // exist for all five of these reasons (moveVocabularyCollection
      // resolves source/destination existence and the no-op short-circuit
      // BEFORE ever reaching validateFolderMove or the name check).
      setFormState({ kind: "moveDestination", sourceId, hasCandidate: true, candidateParentId, error: formatVocabularyCollectionMoveError(result.error) });
      onCollectionsChanged();
      return;
    }

    // Success. Same id stays selected (identity never changes) — exit
    // move mode back to normal detail. Ensure the NEW parent is expanded
    // (desktop) so the moved folder is immediately visible; the old
    // ancestor chain is left exactly as it was (owner-locked: never
    // aggressively cleaned). Background activeScope is never touched
    // here — only reloadCollections, matching every other Manager
    // mutation's "just reload" contract.
    setFormState({ kind: "none" });
    if (candidateParentId !== null) {
      setExpandedIds((previous) => {
        if (previous.has(candidateParentId)) return previous;
        const next = new Set(previous);
        next.add(candidateParentId);
        return next;
      });
    }
    onCollectionsChanged();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex lg:items-center lg:justify-center overflow-y-auto lg:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý thư mục"
      onClick={onClose}
    >
      <div
        className="bg-white w-full min-h-full lg:min-h-0 lg:w-full lg:max-w-4xl lg:h-[min(720px,85vh)] lg:rounded-3xl shadow-2xl border-0 lg:border border-slate-200 overflow-hidden flex flex-col"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="shrink-0 border-b border-slate-200 px-5 py-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">Quản lý thư mục</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 w-8 h-8 rounded-full hover:bg-slate-100 transition-colors shrink-0"
            aria-label="Đóng quản lý thư mục"
            title="Đóng"
          >
            ✕
          </button>
        </div>

        {tree.unsafeCount > 0 && (
          <p className="shrink-0 px-5 py-2 text-xs text-amber-800 bg-amber-50 border-b border-amber-100">
            Có {tree.unsafeCount} thư mục có cấu trúc bị lỗi nên chưa thể hiển thị.
          </p>
        )}

        <div className="flex-1 min-h-0">
          <VocabularyOrganizationManagerDesktop
            className="hidden lg:flex h-full"
            tree={tree}
            selectedCollectionId={selectedCollectionId}
            selectedNode={selectedNode}
            selectedPath={selectedPath}
            expandedIds={expandedIds}
            onSelect={handleSelect}
            onToggleExpand={handleToggleExpand}
            canCreateChild={canCreateChild}
            createChildDisabledReason={createChildDisabledReason}
            formState={formState}
            onStartCreateRoot={handleStartCreateRoot}
            onStartCreateChild={handleStartCreateChild}
            onStartRename={handleStartRename}
            onStartDelete={handleStartDelete}
            onStartMove={handleStartMove}
            onChooseMoveDestination={handleChooseMoveDestination}
            onConfirmMove={handleConfirmMove}
            onCancelForm={handleCancelForm}
            onFormValueChange={handleFormValueChange}
            onSubmitForm={handleSubmitForm}
            onConfirmDelete={handleConfirmDelete}
            onOpenFolder={handleOpenFolder}
          />
          <VocabularyOrganizationManagerMobile
            className="flex lg:hidden h-full"
            tree={tree}
            selectedCollectionId={selectedCollectionId}
            selectedNode={selectedNode}
            selectedPath={selectedPath}
            onSelect={handleSelect}
            onUp={handleUp}
            canCreateChild={canCreateChild}
            createChildDisabledReason={createChildDisabledReason}
            formState={formState}
            onStartCreateRoot={handleStartCreateRoot}
            onStartCreateChild={handleStartCreateChild}
            onStartRename={handleStartRename}
            onStartDelete={handleStartDelete}
            onStartMove={handleStartMove}
            onConfirmMove={handleConfirmMove}
            onCancelForm={handleCancelForm}
            onFormValueChange={handleFormValueChange}
            onSubmitForm={handleSubmitForm}
            onConfirmDelete={handleConfirmDelete}
            onOpenFolder={handleOpenFolder}
          />
        </div>
      </div>
    </div>
  );
}
