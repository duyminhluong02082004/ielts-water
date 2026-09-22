"use client";

import type { VocabularyCollectionWithResolvedCount } from "../../lib/vocabulary/vocabularyData";

type VocabularyFolderSectionProps = {
  /** Already resolved-count-computed by the caller (DIRECT children of the
   * active folder only, DIRECT member counts only — never a recursive
   * descendant total, never a child-folder count). See
   * `listChildVocabularyCollectionsWithResolvedCounts` in vocabularyData.ts. */
  folders: VocabularyCollectionWithResolvedCount[];
  onSelectFolder: (collectionId: string) => void;
};

/**
 * Vocabulary Folder Hierarchy Phase 3 — the first learner-visible piece of
 * hierarchy UI. Renders ONLY the active folder's DIRECT child folders, as
 * compact single-purpose rows, never vocabulary — deliberately not
 * `VocabularyCard` (that component carries a dozen vocabulary-specific
 * concerns — audio, phonetics, note editing, Favorite, due label, delete —
 * none of which apply to a folder; reusing it here would blur the folder/
 * vocabulary distinction rather than save real code).
 *
 * Each row is a single native `<button>` — a folder has exactly one action
 * (open it), unlike `VocabularyCard`'s several independently-actionable
 * controls, so the nested-interactive-content problem that motivated that
 * component's own accessibility fix doesn't apply here. No edit/delete/
 * move affordance on the row itself — this phase is read-only navigation
 * only; folder management stays exactly where it already lives
 * (`VocabularyCollectionHeader`, for the ACTIVE folder only).
 */
export function VocabularyFolderSection({
  folders,
  onSelectFolder,
}: VocabularyFolderSectionProps) {
  if (folders.length === 0) return null;

  return (
    <section className="mb-6" aria-label="Thư mục con">
      <h2 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-2">
        Thư mục
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {folders.map((folder) => (
          <button
            key={folder.id}
            type="button"
            onClick={() => onSelectFolder(folder.id)}
            className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-slate-200/80 shadow-sm hover:border-cyan-300 hover:shadow-md focus-visible:ring-2 focus-visible:ring-cyan-500 transition-all text-left"
          >
            <span aria-hidden="true" className="text-xl shrink-0">
              📁
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-slate-900 truncate" title={folder.name}>
                {folder.name}
              </span>
              <span className="block text-xs text-slate-500">
                {folder.resolvedMemberCount} từ
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
