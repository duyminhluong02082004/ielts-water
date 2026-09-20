"use client";

import type { UnifiedVocabularyItem } from "../../lib/vocabulary/vocabularyData";
import { speakEntryText } from "../../lib/reading-study/speech";
import { setVocabularyItemFavorite } from "../../storage/reading-study/vocabPackStorage";
import { isVocabularyItemDue } from "../../lib/vocabulary/reviewQueue";
import { formatVocabularyActivityDate } from "../../lib/vocabulary/formatVocabularyDate";

type VocabularyItemInspectorProps = {
  item: UnifiedVocabularyItem;
  onClose: () => void;
  onItemUpdated: () => void;
};

// Mirrors VocabularyFilterBar's own "Nguồn" dropdown option labels —
// kept in sync manually since this is the only other consumer; if a
// third one ever needs these, promote to a shared constant.
const SOURCE_KIND_LABELS: Record<UnifiedVocabularyItem["sourceKind"], string> = {
  teacher: "Từ điển bài đọc (Teacher)",
  manual: "Từ tự bôi đen lưu (Manual)",
  quick_translate: "Dịch nhanh (Quick Translate)",
};

// VOC-10 Phase 2B: a future date needs its own formatter, deliberately
// NOT formatVocabularyActivityDate (that helper's `diffDays <= 0 ->
// "Hôm nay"` rule is only safe for past timestamps — a future date one
// day out would also read as "Hôm nay", the exact misleading-copy shape
// formatDueLabel already has. Rather than touch either shared helper
// (Phase 2C's job), this stays a plain absolute calendar date — never
// ambiguous, nothing to get wrong.
function formatAbsoluteDate(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(ms);
}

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
export function VocabularyItemInspector({
  item,
  onClose,
  onItemUpdated,
}: VocabularyItemInspectorProps) {
  function handleToggleFavorite() {
    // Reuses the exact Phase-1B mutation VocabularyCard's own Favorite
    // button calls — same function, same savedVocabularyItemId key, no
    // second favorite state store. onItemUpdated reloads the shared
    // `items` list both the card and this inspector derive their `item`
    // from, so the two stay visually synchronized automatically.
    setVocabularyItemFavorite(item.savedVocabularyItemId, !item.isFavorite);
    onItemUpdated();
  }

  const now = new Date();
  const isDue = isVocabularyItemDue(item, now);

  return (
    <aside className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm lg:sticky lg:top-6">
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
              {isDue ? "Đến hạn ôn" : formatAbsoluteDate(item.nextReviewAt)}
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
