"use client";

import { useState } from "react";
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
  onStartMove: (sourceId: string) => void;
  onConfirmMove: (candidateParentId: string | null) => void;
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

/** A destination row during Move mode — same visual family as
 * `FolderRow`, decorated with eligibility (never removed from the list;
 * corrupted/unsafe folders are already absent from `tree` itself).
 * Tapping always drills in (to inspect children), regardless of THIS
 * folder's own eligibility — a folder that can't itself be the
 * destination (e.g. it's the current parent) may still have eligible
 * children underneath it. */
function MoveDestinationRow({
  node,
  eligible,
  reason,
  onDrillIn,
}: {
  node: VocabularyOrganizationManagerNode;
  eligible: boolean;
  reason: string | null;
  onDrillIn: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onDrillIn}
        title={!eligible && reason ? reason : undefined}
        className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-left transition-colors ${
          eligible ? "bg-white border-slate-200/80" : "bg-slate-50 border-slate-100"
        }`}
      >
        <span className="min-w-0 flex items-center gap-2">
          <span aria-hidden="true" className="text-lg shrink-0">
            📁
          </span>
          <span
            className={`truncate font-semibold ${eligible ? "text-slate-900" : "text-slate-400"}`}
            title={node.name}
          >
            {node.name}
          </span>
          {!eligible && reason && <span className="text-[11px] text-slate-400 truncate">({reason})</span>}
        </span>
        <span aria-hidden="true" className="text-slate-300 shrink-0">
          ›
        </span>
      </button>
    </li>
  );
}

/**
 * Vocabulary Folder Hierarchy Phase 5/6 — mobile Organization Manager:
 * full-screen, single-list-per-screen drill-down (never a squeezed copy of
 * the desktop tree). The current drill screen IS the Manager selection
 * (`selectedCollectionId`/`selectedNode`) — there is no separate
 * "selection-only" tap distinct from drilling in, per the locked mobile
 * architecture. Up-only hierarchy navigation (no full breadcrumb strip).
 *
 * Phase 6 (Move): destination browsing uses its OWN local drill state
 * (`moveDrillPath`, below) — owner-locked to never overwrite
 * `selectedCollectionId`/the normal drill screen, which stays exactly as
 * it was underneath, frozen, while the Move screen is shown on top of it.
 * Reset (to the destination root screen) whenever a NEW move session
 * starts, via the same "adjust state during render on a changed id"
 * pattern this codebase already uses elsewhere (e.g.
 * `VocabularyCollectionHeader`'s `syncedCollectionId`), not a `useEffect`.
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
  onStartMove,
  onConfirmMove,
  onCancelForm,
  onFormValueChange,
  onSubmitForm,
  onConfirmDelete,
  onOpenFolder,
}: VocabularyOrganizationManagerMobileProps) {
  const isCreatingRoot = formState.kind === "createRoot";
  const moveState = formState.kind === "moveDestination" ? formState : null;

  const [moveDrillPath, setMoveDrillPath] = useState<string[]>([]);
  const [syncedMoveSourceId, setSyncedMoveSourceId] = useState<string | null>(moveState?.sourceId ?? null);
  if ((moveState?.sourceId ?? null) !== syncedMoveSourceId) {
    setSyncedMoveSourceId(moveState?.sourceId ?? null);
    setMoveDrillPath([]);
  }

  if (moveState) {
    const sourceNode = tree.nodesById.get(moveState.sourceId);
    const currentFolderId = moveDrillPath.length > 0 ? moveDrillPath[moveDrillPath.length - 1] : null;
    const currentFolderNode = currentFolderId ? (tree.nodesById.get(currentFolderId) ?? null) : null;
    const isAtRootScreen = currentFolderId === null;

    const currentEligibility = evaluateVocabularyFolderMoveDestination(moveState.sourceId, currentFolderId, tree);
    const currentDisabledReason = currentEligibility.eligible
      ? null
      : formatVocabularyFolderMoveDestinationReason(currentEligibility.reason);

    const children = isAtRootScreen ? tree.safeRoots : (tree.childrenByParentId.get(currentFolderId as string) ?? []);

    const parentLabel =
      moveDrillPath.length >= 2
        ? (tree.nodesById.get(moveDrillPath[moveDrillPath.length - 2])?.name ?? "Thư mục gốc")
        : "Thư mục gốc";

    function handleDrillIn(id: string) {
      setMoveDrillPath((previous) => [...previous, id]);
    }
    function handleDrillUp() {
      setMoveDrillPath((previous) => previous.slice(0, -1));
    }

    return (
      <div className={`${className} flex-col min-h-0 overflow-y-auto p-4`}>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-base font-bold text-slate-900 truncate" title={sourceNode?.name ?? ""}>
            Di chuyển &quot;{sourceNode?.name ?? ""}&quot;
          </h3>
          <button
            type="button"
            onClick={onCancelForm}
            className="text-xs font-semibold text-slate-500 hover:text-slate-700 shrink-0"
          >
            Hủy
          </button>
        </div>

        {moveState.error && <p className="text-xs text-red-600 mb-3">{moveState.error}</p>}

        {!isAtRootScreen && (
          <button
            type="button"
            onClick={handleDrillUp}
            className="text-sm font-semibold text-cyan-700 hover:text-cyan-800 mb-3 self-start"
            aria-label={`Quay lại ${parentLabel}`}
          >
            ← {parentLabel}
          </button>
        )}

        {isAtRootScreen ? (
          // Folder Hierarchy Phase 6 — deliberately NOT styled/labeled like
          // the drillable root rows below it (which use a folder icon +
          // bare name, e.g. `MoveDestinationRow`'s "📁 IELTS") — this is a
          // COMMIT action, not a browse-into action, so its own text says
          // "Di chuyển vào…" up front, the same verb-first pattern
          // "Di chuyển vào đây" already uses one level down, and shares
          // that same button's exact visual treatment (never the muted
          // "📂 + bare name" pattern a navigable row uses) so the two
          // commit buttons read as one consistent affordance regardless
          // of which screen the learner is on.
          <div className="mb-3">
            <button
              type="button"
              onClick={() => onConfirmMove(null)}
              disabled={!currentEligibility.eligible}
              title={currentDisabledReason ?? undefined}
              className="w-full text-left text-sm font-semibold px-3 py-2 rounded-xl bg-cyan-700 text-white hover:bg-cyan-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
            >
              Di chuyển vào Thư mục gốc
            </button>
            {!currentEligibility.eligible && currentDisabledReason && (
              <p className="text-xs text-slate-400 mt-1">{currentDisabledReason}</p>
            )}
          </div>
        ) : (
          <div className="mb-3">
            <p className="text-base font-bold text-slate-900 truncate" title={currentFolderNode?.name ?? ""}>
              {currentFolderNode?.name ?? ""}
            </p>
            <button
              type="button"
              onClick={() => onConfirmMove(currentFolderId)}
              disabled={!currentEligibility.eligible}
              title={currentDisabledReason ?? undefined}
              className="w-full text-left text-sm font-semibold px-3 py-2 mt-2 rounded-xl bg-cyan-700 text-white hover:bg-cyan-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
            >
              Di chuyển vào đây
            </button>
            {!currentEligibility.eligible && currentDisabledReason && (
              <p className="text-xs text-slate-400 mt-1">{currentDisabledReason}</p>
            )}
          </div>
        )}

        {children.length > 0 && (
          <ul className="flex flex-col gap-2 mt-2">
            {children.map((child) => {
              const childEligibility = evaluateVocabularyFolderMoveDestination(moveState.sourceId, child.id, tree);
              return (
                <MoveDestinationRow
                  key={child.id}
                  node={child}
                  eligible={childEligibility.eligible}
                  reason={childEligibility.eligible ? null : formatVocabularyFolderMoveDestinationReason(childEligibility.reason)}
                  onDrillIn={() => handleDrillIn(child.id)}
                />
              );
            })}
          </ul>
        )}
      </div>
    );
  }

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
        onStartMove={onStartMove}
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
