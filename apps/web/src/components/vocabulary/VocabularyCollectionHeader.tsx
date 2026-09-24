"use client";

import { useState } from "react";
import {
  createVocabularyCollection,
  deleteVocabularyCollection,
  renameVocabularyCollection,
} from "../../storage/reading-study/vocabularyCollectionStorage";
import {
  formatVocabularyCollectionNameError,
  getVocabularyCollectionDepth,
  type VocabularyCollectionWithResolvedCount,
} from "../../lib/vocabulary/vocabularyData";
import { MAX_VOCABULARY_FOLDER_DEPTH } from "../../lib/vocabulary/folderTree";
import { VocabularyCollectionCreateForm } from "./VocabularyCollectionCreateForm";

type VocabularyCollectionHeaderProps = {
  collection: VocabularyCollectionWithResolvedCount;
  /** Rename keeps the Collection active — just tells the page to reload
   * so the nav badge and this header's own name/count reflect it. */
  onRenamed: () => void;
  /**
   * Delete removes this Collection's memberships only (member vocabulary
   * is untouched) — the page is responsible for returning scope to the
   * right place afterward; this component only fires the signal.
   *
   * Folder Hierarchy Phase 4: carries the just-deleted Collection's own
   * `parentId`, known from `collection.parentId` BEFORE the delete call —
   * never re-queried after deletion (the row no longer exists to query).
   * The page uses it to navigate to the immediate parent for a nested
   * folder, or to "Tất cả" for a root (`parentId === null`), per the
   * locked post-delete navigation model.
   */
  onDeleted: (parentId: string | null) => void;
  /**
   * Folder Hierarchy Phase 4 — fired after a successful child-folder
   * creation, the same "just tells the page to reload" contract as
   * `onRenamed` (never a scope change: creation stays in the current
   * parent, per the locked "do not call handleSelectScope for the
   * newly-created child" behavior).
   */
  onChildCreated: () => void;
};

// VOC-10 Phase 3B — the active-Collection replacement for the plain
// title+count block the system views render. Rename/delete live ONLY
// here (not as a persistent per-row control in the nav) — owner-locked
// V1 scope, revisited only if Collection lists get long enough to need
// it. Reuses this page's already-established inline "click to edit,
// Save/Cancel pair" shape (VocabularyCard's own note editor) and its
// two-step destructive-confirm shape (VocabularyCard's own delete), just
// scaled to name the Collection in the confirm text given the higher
// stakes of deleting a whole album's worth of memberships at once.
export function VocabularyCollectionHeader({
  collection,
  onRenamed,
  onDeleted,
  onChildCreated,
}: VocabularyCollectionHeaderProps) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(collection.name);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isCreatingChild, setIsCreatingChild] = useState(false);
  const [newChildName, setNewChildName] = useState("");
  const [createChildError, setCreateChildError] = useState<string | null>(null);

  // Switching to a DIFFERENT active Collection while a rename/delete
  // confirm was mid-flight for the previous one should not carry that
  // draft/confirm state over — same "adjust state during render" pattern
  // already established elsewhere on this page (RD-21D), not a
  // useEffect.
  const [syncedCollectionId, setSyncedCollectionId] = useState(collection.id);
  if (collection.id !== syncedCollectionId) {
    setSyncedCollectionId(collection.id);
    setRenameValue(collection.name);
    setIsRenaming(false);
    setRenameError(null);
    setIsConfirmingDelete(false);
    setDeleteError(null);
    setIsCreatingChild(false);
    setNewChildName("");
    setCreateChildError(null);
  }

  function handleStartRename() {
    setRenameValue(collection.name);
    setRenameError(null);
    setIsRenaming(true);
    setDeleteError(null);
    setIsCreatingChild(false);
    setCreateChildError(null);
  }

  function handleConfirmRename() {
    const result = renameVocabularyCollection(collection.id, renameValue);
    if (!result.ok) {
      if (result.error === "not_found") {
        // The active Collection no longer exists (e.g. deleted through
        // another means mid-edit) — nothing sensible to rename. Reload
        // and let the page's own defensive stale-scope fallback (in
        // VocabularyPage.tsx) return to Tất cả.
        onRenamed();
        return;
      }
      setRenameError(formatVocabularyCollectionNameError(result.error));
      return;
    }
    setIsRenaming(false);
    setRenameError(null);
    onRenamed();
  }

  function handleCancelRename() {
    setIsRenaming(false);
    setRenameValue(collection.name);
    setRenameError(null);
  }

  // Folder Hierarchy Phase 3: nested folders are now reachable as the
  // active scope through real learner navigation (read-only browsing), so
  // `has_child_folders` is a genuinely reachable refusal, not a
  // theoretical one — the delete must stay in the current folder and tell
  // the learner why, never silently discard the refusal and navigate away
  // as if it had succeeded.
  //
  // Folder Hierarchy Phase 7 (owner-locked): recursive subtree deletion
  // is Organization Manager ONLY — this ordinary header's own
  // `deleteVocabularyCollection` call stays leaf-only, unchanged. Copy
  // only, updated to point the learner at Manager for the branch-delete
  // case, rather than leaving them stuck with no path forward.
  function handleConfirmDelete() {
    const result = deleteVocabularyCollection(collection.id);
    if (!result.ok) {
      setIsConfirmingDelete(false);
      setDeleteError(
        "Thư mục này có thư mục con. Hãy dùng Quản lý thư mục để xóa cả nhánh, hoặc di chuyển/xóa các thư mục con trước.",
      );
      return;
    }
    setIsConfirmingDelete(false);
    setDeleteError(null);
    // Folder Hierarchy Phase 4: `collection.parentId` is read BEFORE the
    // delete call resolves (captured in this closure from the prop this
    // component already held) — the deleted row no longer exists to query
    // afterward, so the known pre-delete value is threaded through
    // directly, never rediscovered post-hoc.
    onDeleted(collection.parentId);
  }

  // Folder Hierarchy Phase 4 — mirrors handleConfirmRename's shape
  // exactly: calls storage directly (this component already owns
  // rename/delete the same way), maps a typed failure through the same
  // `formatVocabularyCollectionNameError` every other Collection-name
  // error in this app already uses, and on success only signals "reload"
  // — never a scope change. Creation stays in the CURRENT parent
  // (`collection.id`), per the locked behavior; the caller must not be
  // tempted to activate the new child here.
  function handleConfirmCreateChild() {
    const result = createVocabularyCollection(newChildName, collection.id);
    if (!result.ok) {
      setCreateChildError(formatVocabularyCollectionNameError(result.error));
      return;
    }
    setIsCreatingChild(false);
    setNewChildName("");
    setCreateChildError(null);
    onChildCreated();
  }

  function handleStartCreateChild() {
    setNewChildName("");
    setCreateChildError(null);
    setIsCreatingChild(true);
    setIsRenaming(false);
    setIsConfirmingDelete(false);
    setDeleteError(null);
  }

  function handleCancelCreateChild() {
    setIsCreatingChild(false);
    setNewChildName("");
    setCreateChildError(null);
  }

  // Folder Hierarchy Phase 4 — display-affordance ONLY (see
  // getVocabularyCollectionDepth's own doc comment): the actual write is
  // still gated exclusively by createVocabularyCollection's own call to
  // validateCreateChildFolder, so a wrong/stale read here can never
  // produce an invalid write. `null` (unresolved/corrupted ancestry) fails
  // closed — treated the same as "cannot create," never assumed valid.
  const activeDepth = getVocabularyCollectionDepth(collection.id);
  const canCreateChild = activeDepth !== null && activeDepth < MAX_VOCABULARY_FOLDER_DEPTH;
  const createChildDisabledReason =
    activeDepth === null
      ? "Cấu trúc thư mục bị lỗi."
      : activeDepth >= MAX_VOCABULARY_FOLDER_DEPTH
        ? "Đã đạt độ sâu tối đa."
        : null;

  return (
    <div className="mb-4">
      {isRenaming ? (
        <div className="max-w-sm">
          <input
            type="text"
            autoFocus
            value={renameValue}
            onChange={(event) => {
              setRenameValue(event.target.value);
              setRenameError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleConfirmRename();
              if (event.key === "Escape") handleCancelRename();
            }}
            className="w-full text-xl font-bold text-slate-900 px-2 py-1 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-cyan-600"
          />
          {renameError && <p className="text-xs text-red-600 mt-1">{renameError}</p>}
          <div className="flex gap-2 mt-1.5">
            <button
              type="button"
              onClick={handleConfirmRename}
              className="text-xs px-3 py-1 bg-cyan-700 text-white rounded font-medium hover:bg-cyan-800"
            >
              Lưu
            </button>
            <button
              type="button"
              onClick={handleCancelRename}
              className="text-xs px-2 py-1 text-slate-600 hover:bg-slate-100 rounded"
            >
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1
            className="text-xl font-bold text-slate-900 truncate max-w-full"
            title={collection.name}
          >
            {collection.name}
          </h1>
          <div className="flex items-center gap-1 text-xs">
            <button
              type="button"
              onClick={handleStartRename}
              className="px-2 py-1 rounded-lg text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 font-semibold transition-colors whitespace-nowrap"
            >
              ✎ Đổi tên
            </button>
            {isConfirmingDelete ? (
              <span className="flex items-center gap-1 whitespace-nowrap">
                <span className="text-slate-500">Xóa bộ này?</span>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="text-red-700 font-bold px-1.5 py-0.5 bg-red-50 rounded hover:bg-red-100"
                >
                  Xóa
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(false)}
                  className="text-slate-500 px-1 hover:text-slate-700"
                >
                  Hủy
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsConfirmingDelete(true);
                  setDeleteError(null);
                  setIsCreatingChild(false);
                  setCreateChildError(null);
                }}
                className="px-2 py-1 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 font-semibold transition-colors whitespace-nowrap"
              >
                🗑️ Xóa bộ
              </button>
            )}
            {canCreateChild ? (
              <button
                type="button"
                onClick={handleStartCreateChild}
                className="px-2 py-1 rounded-lg text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 font-semibold transition-colors whitespace-nowrap"
              >
                + Tạo thư mục con
              </button>
            ) : (
              <button
                type="button"
                disabled
                title={createChildDisabledReason ?? undefined}
                className="px-2 py-1 rounded-lg text-slate-300 font-semibold whitespace-nowrap cursor-not-allowed"
              >
                + Tạo thư mục con
              </button>
            )}
          </div>
        </div>
      )}

      {isCreatingChild && (
        <div className="max-w-sm mt-2">
          <VocabularyCollectionCreateForm
            value={newChildName}
            onChange={(value) => {
              setNewChildName(value);
              setCreateChildError(null);
            }}
            onSubmit={handleConfirmCreateChild}
            onCancel={handleCancelCreateChild}
            error={createChildError}
            placeholder="Tên thư mục con"
            submitLabel="Tạo"
            inputAriaLabel="Tên thư mục con"
          />
        </div>
      )}

      <p className="text-sm text-slate-500 mt-0.5">{collection.resolvedMemberCount} từ</p>
      {deleteError && <p className="text-xs text-red-600 mt-1">{deleteError}</p>}
      {!canCreateChild && createChildDisabledReason && (
        <p className="text-xs text-slate-400 mt-1">
          + Tạo thư mục con: {createChildDisabledReason}
        </p>
      )}
    </div>
  );
}
