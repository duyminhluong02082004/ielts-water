"use client";

import { useState } from "react";
import {
  deleteVocabularyLibraryItem,
  getContextLabel,
  type UnifiedVocabularyItem,
} from "../../lib/vocabulary/vocabularyData";
import { speakEntryText } from "../../lib/reading-study/speech";
import {
  setVocabularyItemFavorite,
  updateSavedLexiconItemFields,
} from "../../storage/reading-study/vocabPackStorage";
import { updateManualLexiconSelectionNote } from "../../storage/reading-study/manualLexiconStorage";
import { stripIpaSlashes } from "../../lib/vocabulary/ipa";
import { formatDueLabel } from "../../lib/vocabulary/reviewScheduler";
import { isVocabularyItemDue } from "../../lib/vocabulary/reviewQueue";

type VocabularyCardProps = {
  item: UnifiedVocabularyItem;
  onItemUpdated: () => void;
  /**
   * VOC-10 Phase 2B — both optional so the lesson-context grid (which has
   * no right rail / inspector to select into) can keep rendering
   * VocabularyCard exactly as before, with zero changes at that call
   * site. Only the default Library shell passes these.
   */
  isSelected?: boolean;
  onToggleSelect?: () => void;
  /**
   * VOC-10 Phase 3C — multi-select mode. All optional, additive, so the
   * lesson-context grid needs zero changes. `isMultiSelectMode` governs
   * which of the two selection behaviors a card exposes (never both at
   * once — see `isSelectable`/`isMultiSelectable` below); the single-item
   * `isSelected`/`onToggleSelect` pair stays wired exactly as Phase 2B
   * left it and simply goes inert while multi-select is active, since the
   * page never sets `isSelected`/calls `onToggleSelect` during that mode
   * (selectedItemId is cleared before entering).
   */
  isMultiSelectMode?: boolean;
  isMultiSelected?: boolean;
  onToggleMultiSelect?: () => void;
};

export function VocabularyCard({
  item,
  onItemUpdated,
  isSelected = false,
  onToggleSelect,
  isMultiSelectMode = false,
  isMultiSelected = false,
  onToggleMultiSelect,
}: VocabularyCardProps) {
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteValue, setNoteValue] = useState(item.userNote || "");
  const [hasNoteError, setHasNoteError] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  function handlePlayAudio() {
    speakEntryText(item.term);
  }

  function handleSaveNote() {
    // Quick Translate items are stored as a ManualLexiconSelection too
    // (same underlying record as "manual", distinguished only by
    // sourceKind) — its note lives on that record's own `note` field,
    // never on SavedLexiconItem.userNote, so it must take the same path.
    let isSaved = false;
    try {
      isSaved =
        item.sourceKind === "manual" || item.sourceKind === "quick_translate"
          ? updateManualLexiconSelectionNote(item.id, noteValue)
          : updateSavedLexiconItemFields({
              savedVocabularyItemId: item.savedVocabularyItemId,
              lessonId: item.lessonId,
              entryId: item.id,
              userNote: noteValue,
            });
    } catch {
      // storage full or blocked: reported below
    }

    // Not saved: keep the editor open, with the learner's text in it.
    setHasNoteError(!isSaved);
    if (!isSaved) return;

    setIsEditingNote(false);
    onItemUpdated();
  }

  function handleToggleFavorite() {
    // VOC-10 Phase 1B: keyed on the learner-owned identity, never on
    // item.id (a legacy source ref) — unlike handleSaveNote/handleDelete
    // above, this never branches on sourceKind, since every item exposes
    // the same savedVocabularyItemId regardless of where it came from.
    setVocabularyItemFavorite(item.savedVocabularyItemId, !item.isFavorite);
    onItemUpdated();
  }

  function handleDelete() {
    // VOC-10 Phase 3D — the one canonical Library delete orchestration
    // (identity + provenance/membership cascade, plus the legacy Manual
    // Selection source when applicable), shared with bulk Delete. See
    // deleteVocabularyLibraryItem's own doc comment for why this is not
    // the same operation as Reading-side "un-save from My Lexicon."
    deleteVocabularyLibraryItem(item);
    setIsDeleting(false);
    onItemUpdated();
  }

  const now = new Date();
  const isDue = isVocabularyItemDue(item, now);
  const dueLabel = formatDueLabel(item.nextReviewAt, item.reviewCount, now);

  // VOC-10 Phase 2B (corrected post-audit): only when a selection handler
  // was actually supplied (the lesson-context grid passes none, so the
  // card stays exactly as it was there — no accessibility surface change
  // at that call site at all).
  //
  // Audit finding: role="button" on the whole card — while it contains
  // four independently-actionable *different* controls (audio, Favorite,
  // note, delete) — is a real nested-interactive-content problem, not
  // just a style choice. It's NOT equivalent to LexiconOverviewModal's
  // source cards, which nest exactly one button that performs the SAME
  // action the card itself already does; this card nested four unrelated
  // ones. A screen reader landing on the card announced a single atomic
  // button while four further, different buttons sat inside it —
  // AT-dependent, unreliable, and the outer aria-label suppressed the
  // card's own rich text (meaning/context/collocations) for anyone
  // browsing by button role.
  //
  // Fix: the outer div is no longer role="button"/tabIndex — it keeps a
  // plain onClick (mouse-anywhere-on-card convenience only, not exposed
  // to the accessibility tree as interactive, so it can't misrepresent
  // itself). The term becomes a real native <button> nested inside the
  // <h3> (same shape as a clickable article headline — nesting a button
  // inside a *heading* is standard; nesting a button inside another
  // *button* was the actual anti-pattern). A native button gets Enter/
  // Space and tab-focus for free, so this needs no manual keydown
  // handling at all. Its own onClick stops propagation first, same as
  // every other inner control, so a click on it can't double-toggle via
  // the outer div's handler.
  // VOC-10 Phase 3C: multi-select governs the card's click behavior
  // whenever it's active — never single-select AND multi-select at once.
  // The page structurally guarantees selectedItemId/onToggleSelect are
  // inert during multi-select (cleared before entering, never re-set by
  // this component while `isMultiSelectMode` is true), so this is the
  // one place that decision is made explicit.
  const isSelectable = Boolean(onToggleSelect) && !isMultiSelectMode;
  const isMultiSelectable = isMultiSelectMode && Boolean(onToggleMultiSelect);

  // VOC-10 Phase 3C: multi-selected styling is deliberately a different
  // hue (indigo) from single-selection's cyan — owner-locked requirement
  // that it read as "calm and distinct from... normal single-item
  // selection" (and from Favorite's amber / due's cyan footer text /
  // scheduler state, none of which this touches). Cyan stays exactly
  // what it already meant (single-item selection, and this app's general
  // primary-action color) rather than being overloaded for two meanings.
  const isCardSelected = isMultiSelectMode ? isMultiSelected : isSelected;

  return (
    <div
      onClick={
        isMultiSelectable
          ? () => onToggleMultiSelect?.()
          : isSelectable
            ? () => onToggleSelect?.()
            : undefined
      }
      className={`bg-white rounded-2xl border p-5 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between ${
        isCardSelected
          ? isMultiSelectMode
            ? "border-indigo-500 ring-2 ring-indigo-500/40 bg-indigo-50/30"
            : "border-cyan-500 ring-2 ring-cyan-500/40"
          : "border-slate-200/80"
      } ${isSelectable || isMultiSelectable ? "cursor-pointer" : ""}`}
    >
      <div>
        {/* Header: Term, Type, Level, Audio — VOC-10 Phase 2A: the
            internal 4-state status pill (Mới lưu/Đang học/Đã thuộc/Ẩn) is
            deliberately not shown here anymore; the due/review-timing line
            in the footer below already carries the learner-useful part of
            that information without naming an internal scheduler state. */}
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {isMultiSelectMode ? (
            // VOC-10 Phase 3C: a real native checkbox is the one
            // accessible control for toggling multi-selection — same
            // "native control gets keyboard/AT support for free, zero
            // manual ARIA" principle the single-select term-button
            // already established. The term itself goes back to plain,
            // non-interactive text here: it isn't "open the inspector"
            // in this mode (that's structurally disabled — see
            // isSelectable above), so it doesn't need its own control,
            // and having both a checkbox AND a redundant button toggling
            // the identical thing would just be two controls for one
            // action. onClick (not only onChange) stops propagation —
            // native checkboxes fire click before change, and without
            // this the outer div's own onClick would also fire on the
            // same click, double-toggling back to no visible change.
            <>
              <input
                type="checkbox"
                checked={isMultiSelected}
                onChange={() => onToggleMultiSelect?.()}
                onClick={(event) => event.stopPropagation()}
                className="w-5 h-5 rounded border-slate-300 text-indigo-600 focus:ring-2 focus:ring-indigo-500 shrink-0 cursor-pointer"
                aria-label={
                  isMultiSelected
                    ? `Bỏ chọn từ ${item.term}`
                    : `Chọn từ ${item.term}`
                }
              />
              <h3 className="text-xl font-bold text-slate-900">{item.term}</h3>
            </>
          ) : isSelectable ? (
            <h3 className="text-xl font-bold text-slate-900">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleSelect?.();
                }}
                className="text-left hover:underline focus-visible:ring-2 focus-visible:ring-cyan-500 rounded"
                aria-pressed={isSelected}
                aria-label={
                  isSelected
                    ? `Bỏ chọn từ ${item.term}`
                    : `Chọn từ ${item.term} để xem chi tiết`
                }
              >
                {item.term}
              </button>
            </h3>
          ) : (
            <h3 className="text-xl font-bold text-slate-900">{item.term}</h3>
          )}

          {item.type && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {item.type}
            </span>
          )}

          {item.level && (
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200">
              {item.level}
            </span>
          )}

          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              handlePlayAudio();
            }}
            className="inline-flex items-center justify-center w-7 h-7 rounded-full text-slate-500 hover:text-cyan-700 hover:bg-cyan-50 transition-colors"
            title="Nghe phát âm"
            aria-label={`Nghe phát âm từ ${item.term}`}
          >
            🔊
          </button>
        </div>

        {/* Phonetics */}
        {(item.ipaUK || item.ipaUS) && (
          <div className="text-xs text-slate-500 font-mono mb-2 flex gap-3">
            {item.ipaUK && <span>UK: /{stripIpaSlashes(item.ipaUK)}/</span>}
            {item.ipaUS && <span>US: /{stripIpaSlashes(item.ipaUS)}/</span>}
          </div>
        )}

        {/* Meaning in Vietnamese */}
        <div className="text-base font-semibold text-cyan-950 mb-2">
          {item.meaningVi}
        </div>

        {/* English simple meaning if available */}
        {item.simpleMeaningEn && (
          <div className="text-sm text-slate-600 mb-3 italic">
            &quot;{item.simpleMeaningEn}&quot;
          </div>
        )}

        {/* Context Sentence */}
        {item.contextSentence && (
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 text-xs text-slate-700 mb-3">
            {getContextLabel(item).isNote ? (
              <>
                <div className="font-medium text-slate-500 mb-1">{getContextLabel(item).label}:</div>
                <p className="text-slate-800 leading-relaxed">{item.contextSentence}</p>
              </>
            ) : (
              <>
                <div className="font-medium text-slate-500 mb-1">{getContextLabel(item).label}:</div>
                <p className="italic text-slate-800 leading-relaxed">
                  &quot;{item.contextSentence}&quot;
                </p>
              </>
            )}
            {item.contextMeaningVi && (
              <p className="text-slate-500 mt-1 border-t border-slate-200/60 pt-1">
                {item.contextMeaningVi}
              </p>
            )}
          </div>
        )}

        {/* Collocations & Synonyms */}
        {(item.collocations.length > 0 || item.synonyms.length > 0) && (
          <div className="flex flex-wrap gap-2 text-xs mb-3">
            {item.collocations.slice(0, 3).map((col, idx) => (
              <span key={idx} className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">
                + {col}
              </span>
            ))}
            {item.synonyms.slice(0, 2).map((syn, idx) => (
              <span key={idx} className="bg-emerald-50 text-emerald-800 border border-emerald-100 px-2 py-0.5 rounded-md">
                ≈ {syn}
              </span>
            ))}
          </div>
        )}

        {/* User Note — the whole editing block/display box get one
            stopPropagation each (on their outer element) rather than on
            every individual textarea/button inside, since any click
            inside bubbles through that outer element first. */}
        {isEditingNote ? (
          <div
            onClick={(event) => event.stopPropagation()}
            className="mt-2 mb-3 bg-amber-50/50 p-2 rounded-xl border border-amber-200"
          >
            <textarea
              className="w-full text-xs p-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-cyan-600 text-slate-800"
              rows={2}
              placeholder="Ghi chú cá nhân (ngữ cảnh, cách dùng, lưu ý)..."
              value={noteValue}
              onChange={(e) => setNoteValue(e.target.value)}
            />
            {hasNoteError && (
              <p role="alert" className="text-xs text-rose-700 mt-1">
                Chưa lưu được ghi chú. Tải lại trang rồi thử lại.
              </p>
            )}
            <div className="flex justify-end gap-2 mt-1">
              <button
                type="button"
                onClick={() => {
                  setHasNoteError(false);
                  setIsEditingNote(false);
                }}
                className="text-xs px-2 py-1 text-slate-600 hover:bg-slate-200 rounded"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleSaveNote}
                className="text-xs px-3 py-1 bg-cyan-700 text-white rounded font-medium hover:bg-cyan-800"
              >
                Lưu ghi chú
              </button>
            </div>
          </div>
        ) : (
          item.userNote && (
            <div
              onClick={(event) => {
                event.stopPropagation();
                setIsEditingNote(true);
              }}
              className="text-xs bg-amber-50 text-amber-900 p-2 rounded-xl border border-amber-200/70 mb-3 cursor-pointer hover:bg-amber-100/70 transition-colors"
              title="Nhấn để sửa ghi chú"
            >
              <span className="font-semibold">📝 Ghi chú:</span> {item.userNote}
            </div>
          )
        )}
      </div>

      {/* Footer: Origin Lesson & Actions
          Visual polish: the left info column now grows/shrinks with
          whatever space the (fixed-width, flex-shrink-0) action buttons
          on the right leave behind, rather than a fixed 180px cap —
          truncation only kicks in when the card's actual width demands
          it. Both lines get `truncate` + `whitespace-nowrap` so a tight
          card ellipsizes cleanly instead of breaking mid-word/stacking
          onto extra lines (e.g. "Chưa ôn lần nào" wrapping to 3 lines,
          or "Ghi chú" splitting into "Ghi"/"chú" below). No labels
          hidden — same actions, just robust at the new card minimum. */}
      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          <span
            className="text-slate-500 truncate whitespace-nowrap"
            title={item.lessonTitle}
          >
            📍 {item.lessonTitle}
          </span>
          <span
            className={`text-[11px] font-medium truncate whitespace-nowrap ${
              isDue ? "text-cyan-700" : "text-slate-400"
            }`}
            title={`Số lần đã ôn: ${item.reviewCount}`}
          >
            🗓️ {dueLabel}
          </span>
        </div>

        <div
          onClick={(event) => event.stopPropagation()}
          className="flex items-center gap-1.5 shrink-0"
        >
          <button
            type="button"
            onClick={handleToggleFavorite}
            className={`px-1.5 py-1 rounded transition-colors ${
              item.isFavorite
                ? "text-amber-500 hover:text-amber-600"
                : "text-slate-300 hover:text-amber-500"
            }`}
            title={item.isFavorite ? "Bỏ yêu thích" : "Đánh dấu yêu thích"}
            aria-label={
              item.isFavorite
                ? `Bỏ yêu thích từ ${item.term}`
                : `Đánh dấu yêu thích từ ${item.term}`
            }
            aria-pressed={item.isFavorite}
          >
            {item.isFavorite ? "⭐" : "☆"}
          </button>

          {!isEditingNote && !item.userNote && (
            <button
              type="button"
              onClick={() => setIsEditingNote(true)}
              className="text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded hover:bg-slate-100 transition-colors whitespace-nowrap"
              title="Thêm ghi chú cá nhân"
            >
              + Ghi chú
            </button>
          )}

          {isDeleting ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDelete}
                className="text-red-700 font-bold px-1.5 py-0.5 bg-red-50 rounded hover:bg-red-100"
              >
                Xóa?
              </button>
              <button
                type="button"
                onClick={() => setIsDeleting(false)}
                className="text-slate-500 px-1 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
          ) : (
            // VOC-10 Phase 3C: disabled (not hidden — hiding it would
            // shift this row's layout) while multi-select is active.
            // Audio/Favorite/note stay fully usable there (non-
            // destructive, already stopPropagation-isolated from the
            // card's own toggle), but per-card delete is the one
            // genuinely destructive control here, and it now sits right
            // next to a brand-new checkbox in a busier row — bulk
            // Delete in the right rail is the intended path for
            // destructive action during multi-select, so this is
            // disabled specifically to cut the "meant to check the box,
            // deleted the word instead" misclick risk rather than
            // leaving two competing destructive/selection controls live
            // in the same small area.
            <button
              type="button"
              onClick={() => setIsDeleting(true)}
              disabled={isMultiSelectMode}
              className={`px-1.5 py-1 rounded transition-colors ${
                isMultiSelectMode
                  ? "text-slate-200 cursor-not-allowed"
                  : "text-slate-400 hover:text-red-600"
              }`}
              title={
                isMultiSelectMode
                  ? "Dùng thao tác xóa hàng loạt trong chế độ chọn nhiều"
                  : "Xóa khỏi sổ từ"
              }
              aria-label="Xóa từ"
            >
              🗑️
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
