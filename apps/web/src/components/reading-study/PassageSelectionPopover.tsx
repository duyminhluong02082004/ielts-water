"use client";

import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useEffect, useRef, useState } from "react";

import styles from "../../styles/readingStudy.module.css";

import type { QuestionSelectionBoundaryTarget } from "../../lib/reading-exam/questionSelectionBoundary";

// Fields every pending selection carries regardless of source — this
// component only ever reads these, never passage- or question-specific
// fields, so it needs no changes beyond this type widening (Batch 4).
type PendingManualSelectionCommon = {
  /** Unique per captured selection — used as the popover's React key so
   * its internal text/note state always resets for a fresh selection. */
  key: string;
  /** Anchored (viewport-fixed) position — ignored when isDocked is true. */
  top: number;
  left: number;
  /** Narrow/mobile viewport: render as a compact, bottom-centered dock
   * instead of anchored near the selection, so it can never overflow or
   * hide the note field on a small screen. */
  isDocked: boolean;
  selectedText: string;
  contextSentence: string;
  /** Character offsets of selectedText within the source region's plain
   * text, captured alongside the selection. This component always passes
   * them straight through to onAdd unedited — it has no access to the
   * source paragraph text to re-derive them itself. If the learner has
   * since hand-edited selectedText, the PARENT (onAdd's implementation)
   * is responsible for re-anchoring these onto the real source before
   * saving, and refusing (returning false) rather than saving stale ones
   * when it can't — see ReadingStudyPage's resolveEditedSelectionRange. */
  startOffset: number;
  endOffset: number;
};

export type PendingManualSelection =
  | (PendingManualSelectionCommon & {
      source?: "PASSAGE";
      passageNumber: number;
      paragraphId: string;
      sentenceId?: string;
    })
  | (PendingManualSelectionCommon & {
      source: "QUESTION";
      questionTarget: QuestionSelectionBoundaryTarget;
    });

type PassageSelectionPopoverProps = {
  pending: PendingManualSelection;
  /**
   * Manual Selection integrity hardening — returns `boolean` (was `void`):
   * `true` on a genuine save, `false` when the parent refused (the edited
   * selected text could not be re-anchored unambiguously onto the source
   * paragraph — see ReadingStudyPage's own resolveEditedSelectionRange).
   * The popover uses this to decide whether it should stay open with a
   * visible error, rather than assuming every call succeeded.
   */
  onAdd: (input: {
    selectedText: string;
    note: string;
    startOffset: number;
    endOffset: number;
  }) => boolean;
  onCancel: () => void;
};

/**
 * Small floating popover that appears near a raw text selection in the
 * Study Mode passage. Deliberately does not auto-translate or suggest a
 * meaning — the learner types their own note, nothing is fetched. A note
 * is required: a bare highlighted span with no meaning attached isn't yet
 * a useful vocabulary item, so Save stays disabled until one is typed —
 * and saving writes straight to My Lexicon, not just a holding pool.
 *
 * Clicking outside the popover autosaves with the current draft when it's
 * valid (matches common note-taking blur-to-save UX), and just discards
 * when the note is empty. Escape and the Cancel button always discard,
 * even if a note was typed — they're the explicit "don't save" paths.
 *
 * Manual Selection integrity hardening — `selectedText` stays editable
 * (unchanged product decision), but every save attempt now routes through
 * one `attemptSave` function, shared by the explicit Save button, Enter,
 * AND the outside-click auto-save — never two divergent save paths. It
 * guards against same-tick double-submission with a synchronous ref (a
 * React state flag alone can't prevent two events arriving before a
 * re-render commits), and surfaces a `false` result from `onAdd` (an
 * edit that can't be re-anchored onto the source paragraph) as a visible,
 * non-fatal error that keeps the popover open rather than saving or
 * silently discarding real learner content.
 */
export function PassageSelectionPopover({
  pending,
  onAdd,
  onCancel,
}: PassageSelectionPopoverProps) {
  const [selectedText, setSelectedText] = useState(pending.selectedText);
  const [note, setNote] = useState("");
  const [reAnchorError, setReAnchorError] = useState(false);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  // Synchronous same-tick guard — two Enter/click events can arrive
  // before a React state update commits, so the guard cannot live in
  // state alone. Left `true` after a successful save (never reset): the
  // popover is about to unmount as the parent clears its own pending
  // selection, and no further submission should reach `onAdd` in the
  // brief window before that re-render lands. Reset to `false` only when
  // a save attempt is refused (validation failure or a thrown error), so
  // the learner can fix the draft and try again.
  const isSubmittingRef = useRef(false);

  // Mirrors the live draft on every render so the outside-click listener
  // below (registered once, not re-subscribed per keystroke) always reads
  // the current values rather than a stale closure.
  const draftRef = useRef({ selectedText, note });
  draftRef.current = { selectedText, note };

  // Manual Selection integrity hardening — the single save path every
  // trigger (Save button, Enter, outside-click auto-save) funnels
  // through. Returns nothing; its only job is to call `onAdd` at most
  // once per attempt and reflect the outcome in local state.
  function attemptSave(draft: { selectedText: string; note: string }) {
    if (isSubmittingRef.current) return;

    const trimmedSelectedText = draft.selectedText.trim();
    const trimmedNote = draft.note.trim();
    if (!trimmedSelectedText || !trimmedNote) return;

    isSubmittingRef.current = true;

    let saved: boolean;
    try {
      saved = onAdd({
        selectedText: trimmedSelectedText,
        note: trimmedNote,
        startOffset: pending.startOffset,
        endOffset: pending.endOffset,
      });
    } catch (error) {
      // Preserve existing exception semantics — never swallow the
      // original error just to keep the popover alive — but release the
      // guard first so a retry after the error is possible at all.
      isSubmittingRef.current = false;
      throw error;
    }

    if (saved) {
      setReAnchorError(false);
      return;
    }

    isSubmittingRef.current = false;
    setReAnchorError(true);
  }

  // Focus goes to the note/meaning field, not the selected-text field —
  // the learner most likely wants to type the meaning right away, and the
  // selected text is usually already correct. Remounts per selection
  // (parent keys this component on pending.key), so a plain mount-time
  // focus is enough — no need to re-focus on every prop change.
  useEffect(() => {
    noteInputRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  // Clicking outside the popover autosaves the current draft when valid,
  // otherwise discards — the popover's own live state decides this, since
  // it's the only place that has it (the parent only ever sees the
  // originally-captured selection, not this in-progress edit). Routes
  // through the SAME attemptSave as Save/Enter — an edit that can't be
  // re-anchored is never silently saved with stale offsets just because
  // the learner happened to click away rather than press Save, and real
  // typed content (a non-empty note) is never silently discarded either.
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current?.contains(event.target as Node)) return;

      const draft = draftRef.current;
      const canSaveDraft = Boolean(draft.selectedText.trim()) && Boolean(draft.note.trim());

      if (!canSaveDraft) {
        onCancel();
        return;
      }

      attemptSave(draft);
    }

    document.addEventListener("mousedown", handlePointerDown);

    return () => document.removeEventListener("mousedown", handlePointerDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onCancel]);

  const canSave = Boolean(selectedText.trim()) && Boolean(note.trim());

  // Single source of truth for the save guard — both the button's
  // disabled state and the Enter-key path route through this, so a note
  // is required no matter which path triggers the save.
  function handleSaveClick() {
    if (!canSave) return;
    attemptSave({ selectedText, note });
  }

  function handleEnterSubmits(
    event: ReactKeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key !== "Enter") return;
    // IME composition guard — Enter used to confirm a composed character
    // (CJK input methods in particular) must never also submit the form;
    // let the native composition finish undisturbed.
    if (event.nativeEvent.isComposing) return;

    event.preventDefault();
    handleSaveClick();
  }

  return (
    <div
      ref={rootRef}
      className={`${styles.selectionPopover} ${
        pending.isDocked ? styles.selectionPopoverDocked : ""
      }`}
      style={pending.isDocked ? undefined : { top: pending.top, left: pending.left }}
      onClick={(event) => event.stopPropagation()}
      onMouseUp={(event) => event.stopPropagation()}
      role="dialog"
      aria-label="Lưu vào Từ vựng của tôi"
    >
      <p className={styles.selectionPopoverKicker}>Lưu vào Từ vựng của tôi</p>

      <input
        type="text"
        className={styles.selectionPopoverTextInput}
        value={selectedText}
        onChange={(event) => {
          setSelectedText(event.target.value);
          // Clears the stale re-anchor error the instant the learner
          // starts fixing the edit, rather than leaving it visible until
          // their next full save attempt.
          setReAnchorError(false);
        }}
        onKeyDown={handleEnterSubmits}
        aria-label="Đoạn đã chọn"
      />

      <p className={styles.selectionPopoverContextLabel}>Câu ví dụ</p>
      <p className={styles.selectionPopoverContextText}>
        {pending.contextSentence}
      </p>

      <input
        ref={noteInputRef}
        type="text"
        className={styles.selectionPopoverNoteInput}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        onKeyDown={handleEnterSubmits}
        placeholder="Ghi chú hoặc nghĩa của từ..."
        aria-label="Ghi chú hoặc nghĩa của từ (bắt buộc)"
      />

      {reAnchorError && (
        <p className={styles.selectionPopoverError} role="alert">
          Phần đã chỉnh sửa không khớp rõ ràng với đoạn văn gốc.
        </p>
      )}

      <div className={styles.selectionPopoverActionRow}>
        <button
          type="button"
          className={styles.selectionPopoverCancelButton}
          onClick={onCancel}
        >
          Huỷ
        </button>

        <button
          type="button"
          className={styles.selectionPopoverAddButton}
          onClick={handleSaveClick}
          disabled={!canSave}
        >
          Lưu vào Từ vựng của tôi
        </button>
      </div>
    </div>
  );
}
