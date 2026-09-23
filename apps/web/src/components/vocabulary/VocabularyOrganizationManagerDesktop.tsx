"use client";

import type { VocabularyCollection } from "../../types/vocabularyCollection.types";
import type {
  VocabularyOrganizationManagerNode,
  VocabularyOrganizationManagerTree,
} from "../../lib/vocabulary/vocabularyData";
import type { VocabularyOrganizationManagerFormState } from "./VocabularyOrganizationManager";
import { VocabularyCollectionCreateForm } from "./VocabularyCollectionCreateForm";
import { VocabularyOrganizationManagerFolderDetail } from "./VocabularyOrganizationManagerFolderDetail";

type VocabularyOrganizationManagerDesktopProps = {
  className?: string;
  tree: VocabularyOrganizationManagerTree;
  selectedCollectionId: string | null;
  selectedNode: VocabularyOrganizationManagerNode | null;
  selectedPath: VocabularyCollection[] | null;
  expandedIds: Set<string>;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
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

type TreeNodeRowProps = {
  node: VocabularyOrganizationManagerNode;
  depth: number;
  tree: VocabularyOrganizationManagerTree;
  expandedIds: Set<string>;
  selectedCollectionId: string | null;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
};

// Folder Hierarchy Phase 5 — nested semantic <ul>/<li> + native buttons,
// deliberately NOT role="tree"/"treeitem": this codebase has no
// roving-tabindex tree keyboard model anywhere, and the ARIA tree pattern
// is incorrect without one. Disclosure (expand/collapse) and selection are
// two separate native <button>s per row, never one ambiguous nested
// control — clicking a row ONLY ever calls `onSelect`, never mutates the
// background Library's activeScope (that bridge is exclusively "Mở thư
// mục", owned by the Manager parent).
function TreeNodeRow({
  node,
  depth,
  tree,
  expandedIds,
  selectedCollectionId,
  onSelect,
  onToggleExpand,
}: TreeNodeRowProps) {
  const children = tree.childrenByParentId.get(node.id) ?? [];
  const hasChildren = node.directChildCount > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedCollectionId === node.id;

  return (
    <li>
      <div className="flex items-center gap-1" style={{ paddingLeft: depth * 14 }}>
        {hasChildren ? (
          <button
            type="button"
            onClick={() => onToggleExpand(node.id)}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? `Thu gọn ${node.name}` : `Mở rộng ${node.name}`}
            className="w-5 h-5 shrink-0 flex items-center justify-center text-slate-400 hover:text-slate-600 rounded"
          >
            {isExpanded ? "▾" : "▸"}
          </button>
        ) : (
          <span className="w-5 h-5 shrink-0" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          aria-current={isSelected ? "true" : undefined}
          className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-sm font-semibold transition-colors ${
            isSelected ? "bg-cyan-700 text-white" : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <span className="truncate flex items-center gap-1.5">
            <span aria-hidden="true">📁</span>
            <span className="truncate" title={node.name}>
              {node.name}
            </span>
          </span>
          <span className={`text-xs font-bold shrink-0 ${isSelected ? "text-cyan-100" : "text-slate-400"}`}>
            {node.resolvedMemberCount}
          </span>
        </button>
      </div>
      {isExpanded && children.length > 0 && (
        <ul>
          {children.map((child) => (
            <TreeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              tree={tree}
              expandedIds={expandedIds}
              selectedCollectionId={selectedCollectionId}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * Vocabulary Folder Hierarchy Phase 5 — desktop Organization Manager:
 * large-modal two-pane layout (tree left / selected-folder detail right),
 * per the locked desktop architecture. Purely presentational — every
 * piece of state and every mutation handler is owned by
 * `VocabularyOrganizationManager` (the parent) and passed down as props.
 */
export function VocabularyOrganizationManagerDesktop({
  className = "",
  tree,
  selectedCollectionId,
  selectedNode,
  selectedPath,
  expandedIds,
  onSelect,
  onToggleExpand,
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
}: VocabularyOrganizationManagerDesktopProps) {
  const isCreatingRoot = formState.kind === "createRoot";

  return (
    <div className={`${className} divide-x divide-slate-200 min-h-0`}>
      <div className="w-64 shrink-0 overflow-y-auto p-3">
        {isCreatingRoot ? (
          <div className="mb-2">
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
            className="w-full text-left text-sm font-semibold px-2 py-1.5 mb-2 rounded-lg text-cyan-700 hover:bg-cyan-50 transition-colors"
          >
            + Tạo bộ
          </button>
        )}

        {tree.safeRoots.length === 0 ? (
          <p className="text-xs text-slate-400 px-2">Chưa có thư mục nào.</p>
        ) : (
          <ul aria-label="Cây thư mục">
            {tree.safeRoots.map((root) => (
              <TreeNodeRow
                key={root.id}
                node={root}
                depth={0}
                tree={tree}
                expandedIds={expandedIds}
                selectedCollectionId={selectedCollectionId}
                onSelect={onSelect}
                onToggleExpand={onToggleExpand}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="flex-1 min-w-0 overflow-y-auto p-5">
        {selectedNode ? (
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
        ) : (
          <p className="text-sm text-slate-400">Chọn một thư mục</p>
        )}
      </div>
    </div>
  );
}
