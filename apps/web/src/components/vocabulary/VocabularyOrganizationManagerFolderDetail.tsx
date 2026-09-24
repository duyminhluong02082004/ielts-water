"use client";

import type { VocabularyCollection } from "../../types/vocabularyCollection.types";
import type { VocabularyOrganizationManagerNode } from "../../lib/vocabulary/vocabularyData";
import type { VocabularyOrganizationManagerFormState } from "./VocabularyOrganizationManager";
import { VocabularyCollectionCreateForm } from "./VocabularyCollectionCreateForm";

type VocabularyOrganizationManagerFolderDetailProps = {
  node: VocabularyOrganizationManagerNode;
  /** Root-first, including `node` itself — `null` only when the ancestor
   * chain cannot be safely proven (never fabricated in that case; the path
   * row is simply omitted). */
  path: VocabularyCollection[] | null;
  canCreateChild: boolean;
  createChildDisabledReason: string | null;
  formState: VocabularyOrganizationManagerFormState;
  onStartCreateChild: (parentId: string) => void;
  onStartRename: (targetId: string, currentName: string) => void;
  onStartDelete: (targetId: string) => void;
  onStartMove: (sourceId: string) => void;
  onCancelForm: () => void;
  onFormValueChange: (value: string) => void;
  onSubmitForm: () => void;
  onConfirmDelete: () => void;
  onOpenFolder: () => void;
};

/**
 * Vocabulary Folder Hierarchy Phase 5 — the selected/current folder's
 * detail-and-actions content, shared verbatim by
 * `VocabularyOrganizationManagerDesktop`'s right pane and
 * `VocabularyOrganizationManagerMobile`'s current-folder screen (real
 * duplication otherwise: identical name/path/counts/actions/inline forms,
 * just sitting inside a different outer shell). Purely presentational —
 * every mutation is a prop call into the Manager parent, which owns all
 * storage calls and interaction state.
 *
 * Deliberately minimal metadata only (name, path, DIRECT vocabulary count,
 * DIRECT child-folder count) — never a recursive total, due count, review
 * count, or source stat; Organization Manager manages folder structure,
 * not a second vocabulary-browsing surface.
 */
export function VocabularyOrganizationManagerFolderDetail({
  node,
  path,
  canCreateChild,
  createChildDisabledReason,
  formState,
  onStartCreateChild,
  onStartRename,
  onStartDelete,
  onStartMove,
  onCancelForm,
  onFormValueChange,
  onSubmitForm,
  onConfirmDelete,
  onOpenFolder,
}: VocabularyOrganizationManagerFolderDetailProps) {
  const isRenaming = formState.kind === "rename" && formState.targetId === node.id;
  const isCreatingChild = formState.kind === "createChild" && formState.parentId === node.id;
  const isConfirmingDelete = formState.kind === "deleteConfirm" && formState.targetId === node.id;

  return (
    <div>
      {isRenaming ? (
        <div className="max-w-sm">
          <input
            type="text"
            autoFocus
            aria-label="Tên thư mục"
            value={formState.value}
            onChange={(event) => onFormValueChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSubmitForm();
            }}
            className="w-full text-lg font-bold text-slate-900 px-2 py-1 rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-cyan-600"
          />
          {formState.error && <p className="text-xs text-red-600 mt-1">{formState.error}</p>}
          <div className="flex gap-2 mt-1.5">
            <button
              type="button"
              onClick={onSubmitForm}
              className="text-xs px-3 py-1 bg-cyan-700 text-white rounded font-medium hover:bg-cyan-800"
            >
              Lưu
            </button>
            <button
              type="button"
              onClick={onCancelForm}
              className="text-xs px-2 py-1 text-slate-600 hover:bg-slate-100 rounded"
            >
              Hủy
            </button>
          </div>
        </div>
      ) : (
        <h3 className="text-lg font-bold text-slate-900 truncate" title={node.name}>
          {node.name}
        </h3>
      )}

      {path && path.length > 0 && (
        <p className="text-xs text-slate-500 mt-1 truncate" title={path.map((p) => p.name).join(" / ")}>
          {path.map((p) => p.name).join(" / ")}
        </p>
      )}

      <p className="text-sm text-slate-600 mt-3">{node.resolvedMemberCount} từ trực tiếp</p>
      <p className="text-sm text-slate-600">{node.directChildCount} thư mục con</p>

      {!isRenaming && (
        <div className="flex flex-wrap gap-2 mt-4">
          <button
            type="button"
            onClick={() => onStartRename(node.id, node.name)}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg text-slate-600 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
          >
            ✎ Đổi tên
          </button>
          <button
            type="button"
            onClick={() => onStartMove(node.id)}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg text-slate-600 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
          >
            Di chuyển…
          </button>
          {canCreateChild ? (
            <button
              type="button"
              onClick={() => onStartCreateChild(node.id)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg text-slate-600 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
            >
              + Tạo thư mục con
            </button>
          ) : (
            <button
              type="button"
              disabled
              title={createChildDisabledReason ?? undefined}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg text-slate-300 cursor-not-allowed"
            >
              + Tạo thư mục con
            </button>
          )}
          {!isConfirmingDelete && (
            <button
              type="button"
              onClick={() => onStartDelete(node.id)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors"
            >
              🗑️ Xóa
            </button>
          )}
          <button
            type="button"
            onClick={onOpenFolder}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg text-cyan-700 bg-cyan-50 hover:bg-cyan-100 transition-colors"
          >
            Mở thư mục
          </button>
        </div>
      )}

      {!canCreateChild && createChildDisabledReason && (
        <p className="text-xs text-slate-400 mt-1">+ Tạo thư mục con: {createChildDisabledReason}</p>
      )}

      {isCreatingChild && (
        <div className="max-w-sm mt-3">
          <VocabularyCollectionCreateForm
            value={formState.value}
            onChange={onFormValueChange}
            onSubmit={onSubmitForm}
            onCancel={onCancelForm}
            error={formState.error}
            placeholder="Tên thư mục con"
            submitLabel="Tạo"
            inputAriaLabel="Tên thư mục con"
          />
        </div>
      )}

      {isConfirmingDelete && formState.kind === "deleteConfirm" && (
        <div className="mt-3 max-w-sm bg-red-50 border border-red-100 rounded-xl p-3">
          <p className="text-xs text-slate-700 font-semibold">
            {formState.preview.descendantCount > 0
              ? `Xóa thư mục “${formState.preview.sourceName}” và ${formState.preview.descendantCount} thư mục con?`
              : `Xóa thư mục “${formState.preview.sourceName}”?`}
          </p>
          <p className="text-xs text-slate-700 mt-1">
            {formState.preview.descendantCount > 0
              ? "Các thư mục này sẽ bị xóa khỏi Bộ từ của tôi. Từ vựng vẫn được giữ trong Sổ từ vựng, nhưng sẽ không còn thuộc các thư mục bị xóa."
              : "Thư mục này sẽ bị xóa khỏi Bộ từ của tôi. Từ vựng vẫn được giữ trong Sổ từ vựng, nhưng sẽ không còn thuộc thư mục này."}
          </p>
          <p className="text-xs text-slate-700 mt-1">
            {formState.preview.uniqueVocabularyItemCount > 0
              ? `${formState.preview.uniqueVocabularyItemCount} từ vựng sẽ không còn thuộc ${
                  formState.preview.descendantCount > 0 ? "các thư mục này" : "thư mục này"
                }.`
              : "Không có từ vựng nào bị ảnh hưởng."}
          </p>
          {formState.error && <p className="text-xs text-red-700 font-semibold mt-2">{formState.error}</p>}
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              onClick={onConfirmDelete}
              className="text-xs font-bold px-3 py-1 bg-red-700 text-white rounded hover:bg-red-800"
            >
              Xóa
            </button>
            <button
              type="button"
              onClick={onCancelForm}
              className="text-xs px-2 py-1 text-slate-600 hover:bg-slate-100 rounded"
            >
              Hủy
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
