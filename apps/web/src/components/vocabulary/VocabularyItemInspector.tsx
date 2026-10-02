"use client";

import { useState } from "react";
import {
  listResolvedCollectionsForItem,
  type UnifiedVocabularyItem,
  type VocabularyOrganizationManagerTree,
} from "../../lib/vocabulary/vocabularyData";
import { speakEntryText } from "../../lib/reading-study/speech";
import { setVocabularyItemFavorite } from "../../storage/reading-study/vocabPackStorage";
import { removeItemFromCollection } from "../../storage/reading-study/vocabularyCollectionStorage";
import { formatDueLabel } from "../../lib/vocabulary/reviewScheduler";
import { formatVocabularyActivityDate } from "../../lib/vocabulary/formatVocabularyDate";
import { VocabularyCollectionPicker } from "./VocabularyCollectionPicker";

type VocabularyItemInspectorProps = {
  item: UnifiedVocabularyItem;
  onClose: () => void;
  onItemUpdated: () => void;
  /**
   * Folder Hierarchy Phase 8 — the full corruption-safe hierarchy,
   * already computed by the page for Organization Manager and passed
   * straight through to the picker below (this component itself never
   * reads it directly — only the picker renders folder rows).
   */
  collectionTree: VocabularyOrganizationManagerTree;
  /** Fired after every membership change (add/remove/create-from-picker)
   * so the page's resolved counts and the active Collection's contents
   * stay in sync — separate from `onItemUpdated` because a membership
   * change never touches the item's own fields (Favorite/note/schedule),
   * only join records. */
  onCollectionsChanged: () => void;
  /**
   * VOC-10 Phase 2C: merged onto this component's own root element,
   * never a wrapping `<div>` — `lg:sticky` requires this element to be
   * the grid's DIRECT child (a `position:sticky` element's containing
   * block for scroll purposes is its own grid area only when the sticky
   * element itself is the grid item; wrapping it in a plain `<div
   * className="hidden lg:block">` demotes that div to the grid item
   * instead, which shrink-wraps to this component's own ~140px content
   * height under `items-start` rather than the grid row's full height —
   * confirmed live: the rail scrolled off-screen after ~1200px of
   * scroll instead of sticking). Optional so the mobile/tablet overlay
   * usage (positioned by its own backdrop wrapper, never sticky) can
   * omit it.
   */
  className?: string;
};

// Mirrors VocabularyFilterBar's own "Nguồn" dropdown option labels —
// kept in sync manually since this is the only other consumer; if a
// third one ever needs these, promote to a shared constant.
const SOURCE_KIND_LABELS: Record<UnifiedVocabularyItem["sourceKind"], string> = {
  teacher: "Từ điển bài đọc (Teacher)",
  manual: "Từ tự bôi đen lưu (Manual)",
  quick_translate: "Dịch nhanh (Quick Translate)",
  mistake: "Từ trong câu làm sai",
  account: "Lưu từ thiết bị khác",
};

// VOC-10 Phase 2B: the right rail's one-selected state. Deliberately
// narrow — only the fields explicitly approved for learner-facing
// display (term, meaning, Favorite, source/lesson, note, review count/
// last/next-reviewed). Never renders status/difficulty/reviewIntervalDays/
// correctCount/wrongCount/any internal id — those are SRS/identity
// machinery, not vocabulary metadata. Note editing is NOT duplicated
// here — the existing card-based note editor remains the only way to
// edit; this only displays what's already there, reusing
// UnifiedVocabularyItem.userNote, which is already source-agnostic
// (vocabularyData.ts normalizes Teacher's SavedVocabularyItem.userNote
// and Manual/Quick Translate's ManualLexiconSelection.note onto this
// one field already — nothing source-specific to branch on here).
//
// VOC-10 Phase 2C: the "next review" line calls the shared, now-fixed
// formatDueLabel — the same function VocabularyCard's footer calls, with
// the same (nextReviewAt, reviewCount, now) inputs. Phase 2B had its own
// local absolute-date formatter here specifically because formatDueLabel
// was still misleading for a never-reviewed item at the time; now that
// it isn't, this consolidates onto the one truthful source rather than
// keeping a second timing formatter around.
export function VocabularyItemInspector({
  item,
  onClose,
  onItemUpdated,
  collectionTree,
  onCollectionsChanged,
  className = "",
}: VocabularyItemInspectorProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  function handleToggleFavorite() {
    // Reuses the exact Phase-1B mutation VocabularyCard's own Favorite
    // button calls — same function, same savedVocabularyItemId key, no
    // second favorite state store. onItemUpdated reloads the shared
    // `items` list both the card and this inspector derive their `item`
    // from, so the two stay visually synchronized automatically.
    setVocabularyItemFavorite(item.savedVocabularyItemId, !item.isFavorite);
    onItemUpdated();
  }

  // VOC-10 Phase 3B — removing a Collection membership only ever calls
  // this one function, keyed on savedVocabularyItemId directly (never
  // .id/term/sourceKind/lessonId, per the locked integrity boundary). It
  // never touches Favorite, userNote, or any scheduler field — a
  // Collection membership is fully independent of all of those.
  function handleRemoveFromCollection(collectionId: string) {
    removeItemFromCollection(collectionId, item.savedVocabularyItemId);
    onCollectionsChanged();
  }

  // Re-derived fresh on every render (a cheap synchronous read over
  // already-small arrays) rather than memoized — this re-runs whenever
  // the page re-renders after onCollectionsChanged/onItemUpdated fires,
  // which is exactly when it needs to.
  const itemCollections = listResolvedCollectionsForItem(item.savedVocabularyItemId);

  const now = new Date();

  return (
    <aside
      className={`bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm lg:sticky lg:top-6 ${className}`}
    >
      <div className="flex items-start justify-between gap-2 mb-4">
        <h2 className="text-sm font-bold uppercase tracking-wide text-cyan-800">
          Chi tiết từ vựng
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-600 w-6 h-6 rounded-full hover:bg-slate-100 transition-colors shrink-0"
          aria-label="Đóng chi tiết từ vựng"
          title="Đóng"
        >
          ✕
        </button>
      </div>

      <div className="flex items-center gap-2 mb-1">
        <h3 className="text-xl font-bold text-slate-900">{item.term}</h3>
        <button
          type="button"
          onClick={() => speakEntryText(item.term)}
          className="inline-flex items-center justify-center w-7 h-7 rounded-full text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 transition-colors shrink-0"
          title="Nghe phát âm"
          aria-label={`Nghe phát âm từ ${item.term}`}
        >
          🔊
        </button>
      </div>
      <p className="text-base font-semibold text-cyan-950 mb-1">{item.meaningVi}</p>
      {item.simpleMeaningEn && (
        <p className="text-sm text-slate-600 italic mb-4">
          &quot;{item.simpleMeaningEn}&quot;
        </p>
      )}

      <button
        type="button"
        onClick={handleToggleFavorite}
        className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold border transition-colors mb-4 ${
          item.isFavorite
            ? "bg-amber-50 border-amber-300 text-amber-700"
            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
        }`}
        aria-pressed={item.isFavorite}
      >
        <span aria-hidden="true">{item.isFavorite ? "⭐" : "☆"}</span>
        {item.isFavorite ? "Đã yêu thích" : "Đánh dấu yêu thích"}
      </button>

      <div className="space-y-4 text-sm border-t border-slate-100 pt-4">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-1">
            Nguồn
          </h4>
          <p className="text-slate-700">{SOURCE_KIND_LABELS[item.sourceKind]}</p>
          <p className="text-slate-500 text-xs mt-0.5">📍 {item.lessonTitle}</p>
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-1">
            Thuộc bộ từ
          </h4>
          {itemCollections.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {itemCollections.map((collection) => (
                <span
                  key={collection.id}
                  className="inline-flex items-center gap-1 text-xs bg-cyan-50 text-cyan-800 border border-cyan-200 rounded-full pl-2.5 pr-1 py-1"
                >
                  <span className="truncate max-w-40">{collection.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveFromCollection(collection.id)}
                    aria-label={`Bỏ "${item.term}" khỏi bộ từ ${collection.name}`}
                    title="Bỏ khỏi bộ từ"
                    className="w-4 h-4 rounded-full hover:bg-cyan-200 flex items-center justify-center shrink-0"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-slate-500 text-xs mb-2">Chưa thuộc bộ từ nào</p>
          )}

          <div className="relative inline-block">
            <button
              type="button"
              onClick={() => setIsPickerOpen((open) => !open)}
              className="text-xs font-semibold text-cyan-700 hover:text-cyan-800 hover:bg-cyan-50 px-2 py-1 rounded-lg transition-colors"
            >
              + Thêm vào bộ từ
            </button>
            {isPickerOpen && (
              <VocabularyCollectionPicker
                savedVocabularyItemIds={[item.savedVocabularyItemId]}
                collectionTree={collectionTree}
                title={`Thêm "${item.term}" vào bộ từ`}
                onClose={() => setIsPickerOpen(false)}
                onChanged={onCollectionsChanged}
              />
            )}
          </div>
        </div>

        {item.userNote && (
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-1">
              Ghi chú
            </h4>
            <p className="text-slate-700 bg-amber-50 border border-amber-200/70 rounded-xl p-2 text-xs leading-relaxed">
              {item.userNote}
            </p>
          </div>
        )}

        <div>
          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-1">
            Ôn tập
          </h4>
          <p className="text-slate-700">
            {item.reviewCount > 0
              ? `Đã ôn ${item.reviewCount} lần`
              : "Chưa ôn lần nào"}
          </p>
          {item.lastReviewedAt && (
            <p className="text-slate-500 text-xs mt-0.5">
              Lần ôn gần nhất: {formatVocabularyActivityDate(item.lastReviewedAt, now)}
            </p>
          )}
          {item.nextReviewAt && (
            <p className="text-slate-500 text-xs mt-0.5">
              Lần ôn tiếp theo:{" "}
              {formatDueLabel(item.nextReviewAt, item.reviewCount, now)}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
