"use client";

import type { VocabularyCollection } from "../../types/vocabularyCollection.types";
import {
  evaluateVocabularyFolderMoveDestination,
  formatVocabularyFolderMoveDestinationReason,
  type VocabularyOrganizationManagerNode,
  type VocabularyOrganizationManagerTree,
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
  onStartMove: (sourceId: string) => void;
  onChooseMoveDestination: (candidateParentId: string | null) => void;
  onConfirmMove: (candidateParentId: string | null) => void;
  onCancelForm: () => void;
  onFormValueChange: (value: string) => void;
  onSubmitForm: () => void;
  onConfirmDelete: () => void;
  onOpenFolder: () => void;
};

/** Threaded into every `TreeNodeRow` while Move mode is active — reusing
 * the EXISTING tree unchanged for browsing (never a second tree
 * component), just decorating each row's click/disabled/highlight
 * semantics. `undefined` (not present) means normal management-selection
 * mode; every row then behaves exactly as it always has. */
type TreeMoveMode = {
  sourceId: string;
  hasChosen: boolean;
  chosenParentId: string | null;
  onChoose: (id: string) => void;
};

type TreeNodeRowProps = {
  node: VocabularyOrganizationManagerNode;
  depth: number;
  tree: VocabularyOrganizationManagerTree;
  expandedIds: Set<string>;
  selectedCollectionId: string | null;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
  moveMode?: TreeMoveMode;
};

// Folder Hierarchy Phase 5/6 — nested semantic <ul>/<li> + native buttons,
// deliberately NOT role="tree"/"treeitem": this codebase has no
// roving-tabindex tree keyboard model anywhere, and the ARIA tree pattern
// is incorrect without one. Disclosure (expand/collapse) and selection are
// two separate native <button>s per row, never one ambiguous nested
// control — clicking a row ONLY ever calls `onSelect` (normal mode) or
// `moveMode.onChoose` (Move mode), never mutates the background Library's
// activeScope (that bridge is exclusively "Mở thư mục", owned by the
// Manager parent) and never overwrites the Manager's own
// `selectedCollectionId` while Move mode is active (owner-locked:
// destination browsing must not overwrite the moved-folder selection).
function TreeNodeRow({
  node,
  depth,
  tree,
  expandedIds,
  selectedCollectionId,
  onSelect,
  onToggleExpand,
  moveMode,
}: TreeNodeRowProps) {
  const children = tree.childrenByParentId.get(node.id) ?? [];
  const hasChildren = node.directChildCount > 0;
  const isExpanded = expandedIds.has(node.id);

  const eligibility = moveMode ? evaluateVocabularyFolderMoveDestination(moveMode.sourceId, node.id, tree) : null;
  const isIneligible = eligibility !== null && !eligibility.eligible;
  const isChosenDestination = moveMode !== undefined && moveMode.hasChosen && moveMode.chosenParentId === node.id;
  const isSelected = !moveMode && selectedCollectionId === node.id;

  function handleRowClick() {
    if (moveMode) {
      if (isIneligible) return;
      moveMode.onChoose(node.id);
      return;
    }
    onSelect(node.id);
  }

  const rowTone = isSelected
    ? "bg-cyan-700 text-white"
    : isChosenDestination
      ? "bg-emerald-600 text-white"
      : isIneligible
        ? "text-slate-300 cursor-not-allowed"
        : "text-slate-700 hover:bg-slate-100";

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
          onClick={handleRowClick}
          disabled={isIneligible}
          title={isIneligible && eligibility && !eligibility.eligible ? formatVocabularyFolderMoveDestinationReason(eligibility.reason) : undefined}
          aria-current={isSelected ? "true" : undefined}
          aria-disabled={isIneligible || undefined}
          className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-sm font-semibold transition-colors ${rowTone}`}
        >
          <span className="truncate flex items-center gap-1.5">
            <span aria-hidden="true">📁</span>
            <span className="truncate" title={node.name}>
              {node.name}
            </span>
          </span>
          <span
            className={`text-xs font-bold shrink-0 ${isSelected || isChosenDestination ? "text-white/80" : "text-slate-400"}`}
          >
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
              moveMode={moveMode}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * Vocabulary Folder Hierarchy Phase 5/6 — desktop Organization Manager:
 * large-modal two-pane layout (tree left / selected-folder detail right).
 * Purely presentational — every piece of state and every mutation handler
 * is owned by `VocabularyOrganizationManager` (the parent) and passed
 * down as props.
 *
 * Phase 6 (Move): reuses this SAME left tree pane, unchanged, as the
 * destination browser while Move mode is active (owner-locked — never a
 * second tree component, never a second modal). Only the right pane
 * swaps to the Move sub-view; the source folder's own Manager selection
 * (`selectedCollectionId`) is never touched by destination browsing.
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
  onStartMove,
  onChooseMoveDestination,
  onConfirmMove,
  onCancelForm,
  onFormValueChange,
  onSubmitForm,
  onConfirmDelete,
  onOpenFolder,
}: VocabularyOrganizationManagerDesktopProps) {
  const isCreatingRoot = formState.kind === "createRoot";
  const moveState = formState.kind === "moveDestination" ? formState : null;

  const treeMoveMode: TreeMoveMode | undefined = moveState
    ? {
        sourceId: moveState.sourceId,
        hasChosen: moveState.hasCandidate,
        chosenParentId: moveState.candidateParentId,
        onChoose: onChooseMoveDestination,
      }
    : undefined;

  const rootDestinationEligibility = moveState
    ? evaluateVocabularyFolderMoveDestination(moveState.sourceId, null, tree)
    : null;
  const isRootChosen = moveState !== null && moveState.hasCandidate && moveState.candidateParentId === null;

  const moveSourceName = moveState ? (tree.nodesById.get(moveState.sourceId)?.name ?? "") : "";
  const moveDestinationLabel = !moveState
    ? ""
    : !moveState.hasCandidate
      ? "chưa chọn"
      : moveState.candidateParentId === null
        ? "Thư mục gốc"
        : (tree.nodesById.get(moveState.candidateParentId)?.name ?? "");

  return (
    <div className={`${className} divide-x divide-slate-200 min-h-0`}>
      <div className="w-64 shrink-0 overflow-y-auto p-3">
        {moveState ? (
          <button
            type="button"
            onClick={() => onChooseMoveDestination(null)}
            disabled={rootDestinationEligibility !== null && !rootDestinationEligibility.eligible}
            title={
              rootDestinationEligibility && !rootDestinationEligibility.eligible
                ? formatVocabularyFolderMoveDestinationReason(rootDestinationEligibility.reason)
                : undefined
            }
            className={`w-full text-left text-sm font-semibold px-2 py-1.5 mb-2 rounded-lg transition-colors ${
              isRootChosen
                ? "bg-emerald-600 text-white"
                : rootDestinationEligibility && !rootDestinationEligibility.eligible
                  ? "text-slate-300 cursor-not-allowed"
                  : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            📂 Thư mục gốc
          </button>
        ) : isCreatingRoot ? (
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
                moveMode={treeMoveMode}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="flex-1 min-w-0 overflow-y-auto p-5">
        {moveState ? (
          <div>
            <h3 className="text-lg font-bold text-slate-900 truncate" title={moveSourceName}>
              Di chuyển &quot;{moveSourceName}&quot;
            </h3>
            <p className="text-sm text-slate-600 mt-3">
              Đích đã chọn: <span className="font-semibold text-slate-900">{moveDestinationLabel}</span>
            </p>
            {moveState.error && <p className="text-xs text-red-600 mt-2">{moveState.error}</p>}
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={onCancelForm}
                className="text-xs px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => onConfirmMove(moveState.candidateParentId)}
                disabled={!moveState.hasCandidate}
                className="text-xs font-bold px-3 py-1.5 bg-cyan-700 text-white rounded-lg hover:bg-cyan-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
              >
                Di chuyển
              </button>
            </div>
          </div>
        ) : selectedNode ? (
          <VocabularyOrganizationManagerFolderDetail
            node={selectedNode}
            path={selectedPath}
            canCreateChild={canCreateChild}
            createChildDisabledReason={createChildDisabledReason}
            formState={formState}
            onStartCreateChild={onStartCreateChild}
            onStartRename={onStartRename}
            onStartDelete={onStartDelete}
            onStartMove={onStartMove}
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
