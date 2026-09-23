"use client";

import type { VocabularyCollection } from "../../types/vocabularyCollection.types";
import type {
  VocabularyOrganizationManagerNode,
  VocabularyOrganizationManagerTree,
} from "../../lib/vocabulary/vocabularyData";
import type { VocabularyOrganizationManagerFormState } from "./VocabularyOrganizationManager";
import { VocabularyCollectionCreateForm } from "./VocabularyCollectionCreateForm";
import { VocabularyOrganizationManagerFolderDetail } from "./VocabularyOrganizationManagerFolderDetail";

type VocabularyOrganizationManagerMobileProps = {
  className?: string;
  tree: VocabularyOrganizationManagerTree;
  selectedCollectionId: string | null;
  selectedNode: VocabularyOrganizationManagerNode | null;
  selectedPath: VocabularyCollection[] | null;
  /** Drilling into a child (tap) — the same `onSelect` the desktop tree
   * uses, since desktop "selected row" and mobile "current drill screen"
   * are the exact same underlying state (owner-locked). */
  onSelect: (id: string) => void;
  onUp: () => void;
  canCreateChild: boolean;
  createChildDisabledReason: string | null;
  formState: VocabularyOrganizationManagerFormState;
  onStartCreateRoot: () => void;
  onStartCreateChild: (parentId: string) => void;
  onStartRename: (targetId: string, currentName: string) => void;
  onStartDelete: (targetId: string) => void;
  onCancelForm: () => void;
  onFormValueChange: (value: string) => void;
  onSubmitForm: () => void;
  onConfirmDelete: () => void;
  onOpenFolder: () => void;
};

function FolderRow({
  node,
  onTap,
}: {
  node: VocabularyOrganizationManagerNode;
  onTap: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onTap}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200/80 text-left"
      >
        <span className="min-w-0 flex items-center gap-2">
          <span aria-hidden="true" className="text-lg shrink-0">
            📁
          </span>
          <span className="truncate font-semibold text-slate-900" title={node.name}>
            {node.name}
          </span>
        </span>
        <span className="text-xs font-bold text-slate-400 shrink-0">{node.resolvedMemberCount}</span>
      </button>
    </li>
  );
}

/**
 * Vocabulary Folder Hierarchy Phase 5 — mobile Organization Manager:
 * full-screen, single-list-per-screen drill-down (never a squeezed copy of
 * the desktop tree). The current drill screen IS the Manager selection
 * (`selectedCollectionId`/`selectedNode`) — there is no separate
 * "selection-only" tap distinct from drilling in, per the locked mobile
 * architecture. Up-only hierarchy navigation (no full breadcrumb strip).
 */
export function VocabularyOrganizationManagerMobile({
  className = "",
  tree,
  selectedNode,
  selectedPath,
  onSelect,
  onUp,
  canCreateChild,
  createChildDisabledReason,
  formState,
  onStartCreateRoot,
  onStartCreateChild,
  onStartRename,
  onStartDelete,
  onCancelForm,
  onFormValueChange,
  onSubmitForm,
  onConfirmDelete,
  onOpenFolder,
}: VocabularyOrganizationManagerMobileProps) {
  const isCreatingRoot = formState.kind === "createRoot";

  if (!selectedNode) {
    // Root screen — the folder list at parentId === null.
    return (
      <div className={`${className} flex-col min-h-0 overflow-y-auto p-4`}>
        {isCreatingRoot ? (
          <div className="mb-3">
            <VocabularyCollectionCreateForm
              value={formState.value}
              onChange={onFormValueChange}
              onSubmit={onSubmitForm}
              onCancel={onCancelForm}
              error={formState.error}
              placeholder="Tên bộ từ"
              submitLabel="Tạo"
              inputAriaLabel="Tên bộ từ"
            />
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartCreateRoot}
            className="w-full text-left text-sm font-semibold px-3 py-2 mb-3 rounded-xl text-cyan-700 bg-cyan-50 hover:bg-cyan-100 transition-colors"
          >
            + Tạo bộ
          </button>
        )}

        {tree.safeRoots.length === 0 ? (
          <p className="text-sm text-slate-400 text-center mt-6">Chưa có thư mục nào.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {tree.safeRoots.map((root) => (
              <FolderRow key={root.id} node={root} onTap={() => onSelect(root.id)} />
            ))}
          </ul>
        )}
      </div>
    );
  }

  const parent = selectedPath && selectedPath.length >= 2 ? selectedPath[selectedPath.length - 2] : null;
  const children = tree.childrenByParentId.get(selectedNode.id) ?? [];
  const isCreatingChildHere = formState.kind === "createChild" && formState.parentId === selectedNode.id;

  return (
    <div className={`${className} flex-col min-h-0 overflow-y-auto p-4`}>
      <button
        type="button"
        onClick={onUp}
        className="text-sm font-semibold text-cyan-700 hover:text-cyan-800 mb-3 self-start"
        aria-label={parent ? `Quay lại thư mục ${parent.name}` : "Quay lại thư mục gốc"}
      >
        ← {parent ? parent.name : "Thư mục gốc"}
      </button>

      <VocabularyOrganizationManagerFolderDetail
        node={selectedNode}
        path={selectedPath}
        canCreateChild={canCreateChild}
        createChildDisabledReason={createChildDisabledReason}
        formState={formState}
        onStartCreateChild={onStartCreateChild}
        onStartRename={onStartRename}
        onStartDelete={onStartDelete}
        onCancelForm={onCancelForm}
        onFormValueChange={onFormValueChange}
        onSubmitForm={onSubmitForm}
        onConfirmDelete={onConfirmDelete}
        onOpenFolder={onOpenFolder}
      />

      {!isCreatingChildHere && children.length > 0 && (
        <ul className="flex flex-col gap-2 mt-4">
          {children.map((child) => (
            <FolderRow key={child.id} node={child} onTap={() => onSelect(child.id)} />
          ))}
        </ul>
      )}
    </div>
  );
}
