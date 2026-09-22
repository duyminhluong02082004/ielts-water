"use client";

import type { VocabularyCollection } from "../../types/vocabularyCollection.types";

type VocabularyFolderBreadcrumbProps = {
  /**
   * The active folder's full root-to-target path (INCLUDING the target),
   * exactly as `getVocabularyCollectionPath` returns it — resolved once by
   * the caller (`VocabularyPage`) and passed down, so this component stays
   * purely presentational. `null` when the ancestor chain cannot be safely
   * proven (a duplicate id, a cycle, or a missing ancestor somewhere in the
   * tree) — the active folder itself may still be perfectly valid in that
   * case (see `getVocabularyCollectionPath`'s own contract); this component
   * renders NOTHING rather than a fabricated or partial breadcrumb/Up
   * control, on both desktop and mobile. A separately-stale active folder
   * id (one that no longer resolves at all) is handled upstream by
   * `VocabularyPage`'s own existing stale-scope fallback, before this
   * component would ever be mounted with such an id — not this
   * component's concern.
   */
  path: VocabularyCollection[] | null;
  /** Navigates to an ancestor (desktop) or the immediate parent (mobile). */
  onNavigate: (collectionId: string) => void;
  /** "Bộ từ của tôi" is non-interactive context text, never a real
   * Collection — clicking it (desktop) or the mobile Up control from a
   * root folder (which has no parent Collection to name) both mean
   * "leave Collection scope entirely," handled the same way system-view
   * navigation already is everywhere else on this page. */
  onNavigateToAll: () => void;
};

/**
 * Vocabulary Folder Hierarchy Phase 3 — desktop breadcrumb + mobile "Up"
 * control for the active folder, both derived from the SAME resolved path
 * prop (never a second, independent traversal here), never persisted.
 *
 * Desktop (`hidden lg:flex`): "Bộ từ của tôi / IELTS / Writing / Task 1" —
 * the root label is plain text, every ancestor is a real `<button>`, the
 * current segment is plain text with `aria-current="page"`.
 *
 * Mobile (`lg:hidden`): one compact "← <parent>" control — never a shrunk
 * copy of the desktop breadcrumb (this codebase's own established mobile
 * pattern, e.g. `VocabularyLibraryNav`'s compact dropdown trigger, already
 * replaces a full strip with a single summary + action rather than
 * squeezing the full list). "← Tất cả" when the active folder is itself a
 * root (no parent Collection exists to name).
 */
export function VocabularyFolderBreadcrumb({
  path,
  onNavigate,
  onNavigateToAll,
}: VocabularyFolderBreadcrumbProps) {
  if (path === null || path.length === 0) return null;

  const ancestors = path.slice(0, -1);
  const parent = path.length >= 2 ? path[path.length - 2] : null;

  return (
    <>
      <nav
        aria-label="Đường dẫn thư mục"
        className="hidden lg:flex flex-wrap items-center gap-1 text-sm text-slate-500 mb-2"
      >
        <span>Bộ từ của tôi</span>
        {ancestors.map((ancestor) => (
          <span key={ancestor.id} className="flex items-center gap-1">
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => onNavigate(ancestor.id)}
              className="max-w-[10rem] truncate hover:text-cyan-700 hover:underline focus-visible:ring-2 focus-visible:ring-cyan-500 rounded"
              title={ancestor.name}
            >
              {ancestor.name}
            </button>
          </span>
        ))}
        <span className="flex items-center gap-1">
          <span aria-hidden="true">/</span>
          <span
            aria-current="page"
            className="max-w-[10rem] truncate font-semibold text-slate-700"
            title={path[path.length - 1].name}
          >
            {path[path.length - 1].name}
          </span>
        </span>
      </nav>

      <div className="lg:hidden mb-2">
        <button
          type="button"
          onClick={() => (parent ? onNavigate(parent.id) : onNavigateToAll())}
          className="text-sm font-semibold text-cyan-700 hover:text-cyan-800 focus-visible:ring-2 focus-visible:ring-cyan-500 rounded px-1 -mx-1"
          aria-label={parent ? `Quay lại thư mục ${parent.name}` : "Quay lại Tất cả"}
        >
          ← {parent ? parent.name : "Tất cả"}
        </button>
      </div>
    </>
  );
}
