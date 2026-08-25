"use client";

import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from "react";
import { useState } from "react";

import {
  isPassageManualLexiconSelection,
  type LexiconEntry,
  type ManualLexiconSelection,
} from "../../types/readingStudy.types";
import {
  isSpeechSynthesisSupported,
  speakEntryText,
} from "../../lib/reading-study/speech";

import styles from "../../styles/readingStudy.module.css";

// RD-09: extracted verbatim from LexiconOverviewModal (Study Mode) so
// StudyAssistDrawer's reframed Review Lexicon workspace can render the
// exact same saved-item cards without depending on that page-level
// component, and without dragging in any of its Study-Mode-only state
// (session/Looked-up-Words tracking, Battle quiz pool building) — none of
// the functions below ever referenced any of that; they only ever took
// plain data + callback props. Study Mode behavior is unchanged: this file
// has the same content it always had, just addressable from two places
// instead of one.

// Batch 4: manualSelections/savedManualSelections are lesson-scoped and can
// now include question-side selections saved from canonical Review —
// getManualSelectionParagraphId/getManualSelectionLocationLabel are the two
// small helpers every consumer below uses instead of touching
// selection.paragraphId directly, since that field doesn't exist on a
// question-sourced record.
export function getManualSelectionParagraphId(
  selection: ManualLexiconSelection,
): string | undefined {
  return isPassageManualLexiconSelection(selection)
    ? selection.paragraphId
    : undefined;
}

export function getManualSelectionLocationLabel(
  selection: ManualLexiconSelection,
  getParagraphLabel: (paragraphId: string) => string,
): string | null {
  if (isPassageManualLexiconSelection(selection)) {
    return getParagraphLabel(selection.paragraphId);
  }

  const { questionTarget } = selection;

  // Batch 7: GROUP_INSTRUCTION/QUESTION_EVIDENCE/QUESTION_GUIDANCE each
  // need their own branch here — none of them carry a `questionId` the way
  // QUESTION_STEM/ANSWER_OPTION do, so the old two-way
  // GROUP_OPTION-vs-questionId ternary would have rendered a broken
  // "Question undefined" label for any of them. Labels pair with the
  // existing "Question group" (GROUP_OPTION) wording rather than
  // reinventing a separate vocabulary.
  if (questionTarget.scope === "GROUP_OPTION") return "Question group";
  if (questionTarget.scope === "GROUP_INSTRUCTION") return "Group instruction";

  if (questionTarget.scope === "QUESTION_EVIDENCE") {
    return `Question ${questionTarget.questionId} · Evidence`;
  }

  if (questionTarget.scope === "QUESTION_GUIDANCE") {
    return `How to answer this (${questionTarget.lang.toUpperCase()})`;
  }

  // Batch 9: same "explicit branch, never the generic fallback" discipline
  // as Batch 7 above — SUMMARY_TEXT_BEFORE has no questionId at all (it
  // would render "Question undefined" through the fallback below), and the
  // rest are questionId-bearing but deserve their own readable label rather
  // than the bare "Question N" every stem/option entry already uses.
  if (questionTarget.scope === "SUMMARY_TEXT_BEFORE") return "Group summary";

  if (questionTarget.scope === "SUMMARY_BLANK_TEXT_AFTER") {
    return `Question ${questionTarget.questionId} · Summary`;
  }

  if (questionTarget.scope === "QUESTION_ANALYSIS") {
    return `Question ${questionTarget.questionId} · Analysis`;
  }

  if (questionTarget.scope === "QUESTION_ANALYSIS_OPTION_CHECK") {
    return `Question ${questionTarget.questionId} · Option check`;
  }

  if (questionTarget.scope === "QUESTION_ANALYSIS_KEYWORD_BRIDGE") {
    return `Question ${questionTarget.questionId} · Keyword bridge`;
  }

  return `Question ${questionTarget.questionId}`;
}

export function isEntryHighlighted(entry: LexiconEntry) {
  return entry.isHighlighted !== false;
}

function Field({ label, children }: { label: string; children?: ReactNode }) {
  if (!children) return null;

  return (
    <div className={styles.detailRow}>
      <strong>{label}</strong>
      <div>{children}</div>
    </div>
  );
}

function ChipList({ items }: { items: string[] }) {
  if (items.length === 0) return null;

  return (
    <div className={styles.detailTagList}>
      {items.map((item) => (
        <span key={item} className={styles.detailTag}>
          {item}
        </span>
      ))}
    </div>
  );
}

// Small icon-only "listen" button reused across every LexiconEntryCard
// (Teacher Lexicon, Looked-up Words, and My Lexicon's authored portion all
// render entries through this same card). Speaks the entry's own text via
// the Web Speech API — never derived from or implying IPA generates
// audio. Renders nothing when speech synthesis isn't available, rather
// than showing a dead button.
function LexiconVoiceButton({ text }: { text: string }) {
  if (!isSpeechSynthesisSupported()) return null;

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    speakEntryText(text);
  }

  return (
    <button
      type="button"
      className={styles.lexiconVoiceButton}
      onClick={handleClick}
      aria-label={`Listen to "${text}"`}
      title="Listen"
    >
      🔊
    </button>
  );
}

const COPY_CONFIRMATION_DURATION_MS = 1500;

// Small icon-only "copy" button reused across every vocabulary card in
// this modal (LexiconEntryCard and ManualSelectionCard alike, covering
// all 4 tabs). Copies only the main word/phrase/selected text — never the
// whole card — and shows a brief inline "Copied" state rather than a
// separate toast. Renders nothing when the Clipboard API isn't available,
// same "hide, don't show a dead button" rule as the voice button above.
function CopyTextButton({ text }: { text: string }) {
  const [isCopied, setIsCopied] = useState(false);

  const isClipboardSupported =
    typeof navigator !== "undefined" && Boolean(navigator.clipboard?.writeText);

  if (!isClipboardSupported) return null;

  async function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    event.stopPropagation();

    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), COPY_CONFIRMATION_DURATION_MS);
    } catch {
      // Clipboard writes can fail (permissions, insecure context) — fail
      // quietly rather than surfacing a scary error for a minor action.
    }
  }

  return (
    <button
      type="button"
      className={`${styles.lexiconCopyButton} ${
        isCopied ? styles.lexiconCopyButtonCopied : ""
      }`}
      onClick={handleClick}
      aria-label={isCopied ? "Copied" : `Copy "${text}"`}
      title={isCopied ? "Copied" : "Copy"}
    >
      {isCopied ? "✓" : "📋"}
    </button>
  );
}

export function LexiconEntryCard({
  entry,
  isSaved,
  paragraphLabel,
  passageNumber,
  showRemoveAction,
  showSavedStatusBadge,
  onToggleSave,
}: {
  entry: LexiconEntry;
  isSaved: boolean;
  paragraphLabel: string | null;
  /** Only passed in the My Lexicon tab, which (unlike Teacher Lexicon /
   * Looked-up Words) now spans every passage in the lesson — a plain
   * paragraph label alone can't tell the learner which passage a saved
   * word came from, since getParagraphLabel only resolves paragraphs in
   * the passage currently on screen. */
  passageNumber?: number;
  /** True in the My Lexicon tab: the main action becomes Remove, not Save. */
  showRemoveAction: boolean;
  /** True only in the Looked-up Words tab — a quick "Not saved" signal so
   * the learner can scan for what's still missing from My Lexicon. Not
   * shown in Teacher Lexicon (bulk Add Teacher Pack is the primary save
   * action there) or My Lexicon (everything there is saved by definition). */
  showSavedStatusBadge: boolean;
  onToggleSave: (entry: LexiconEntry) => void;
}) {
  const highlighted = isEntryHighlighted(entry);

  return (
    <article className={styles.lexiconCard}>
      <div className={styles.lexiconCardHeadRow}>
        <div className={styles.lexiconCardTitleBlock}>
          <h3 className={styles.detailTitle}>{entry.text}</h3>
          <p className={styles.detailMeta}>
            {entry.type} · {entry.level ?? "Level pending"}
            {paragraphLabel ? ` · ${paragraphLabel}` : ""}
            {passageNumber ? ` · Passage ${passageNumber}` : ""}
          </p>
        </div>

        <div className={styles.lexiconCardActionCluster}>
          <LexiconVoiceButton text={entry.text} />
          <CopyTextButton text={entry.text} />

          {showRemoveAction ? (
            <button
              type="button"
              className={styles.lexiconRemoveButton}
              onClick={() => onToggleSave(entry)}
            >
              Remove
            </button>
          ) : (
            <button
              type="button"
              className={`${styles.lexiconSaveButton} ${
                isSaved ? styles.lexiconSaveButtonActive : ""
              }`}
              onClick={() => onToggleSave(entry)}
            >
              {isSaved ? "Saved ✓" : "Save"}
            </button>
          )}
        </div>
      </div>

      <div className={styles.lexiconCardHeadRow}>
        <span
          className={`${styles.lexiconHighlightBadge} ${
            highlighted
              ? styles.lexiconHighlightBadgeOn
              : styles.lexiconHighlightBadgeOff
          }`}
        >
          {highlighted ? "Highlighted in passage" : "Lexicon-only"}
        </span>

        {showSavedStatusBadge && !isSaved ? (
          <span className={styles.notSavedBadge}>Not saved</span>
        ) : null}

        {entry.isAnswerCritical ? (
          <span className={styles.answerCriticalBadge}>answer-critical</span>
        ) : null}
      </div>

      {entry.ipaUK || entry.ipaUS ? (
        <div className={styles.ipaRow}>
          {entry.ipaUK ? (
            <span className={styles.ipaBadge}>UK {entry.ipaUK}</span>
          ) : null}
          {entry.ipaUS ? (
            <span className={styles.ipaBadge}>US {entry.ipaUS}</span>
          ) : null}
        </div>
      ) : null}

      <div className={styles.detailGrid}>
        <Field label="Vietnamese">{entry.meaningVi}</Field>
        <Field label="Simple English">{entry.simpleMeaningEn}</Field>
        <Field label="Collocations">
          <ChipList items={entry.collocations.slice(0, 4)} />
        </Field>
        <Field label="Synonyms">
          <ChipList items={entry.synonyms.slice(0, 4)} />
        </Field>
      </div>

      {entry.exampleBank.length > 0 ? (
        <div className={styles.exampleBank}>
          <strong>Example</strong>
          <div className={styles.exampleItem}>
            <p>{entry.exampleBank[0].en}</p>
            <p>{entry.exampleBank[0].vi}</p>
          </div>
        </div>
      ) : null}
    </article>
  );
}

// Manual selections are not LexiconEntry objects (no IPA/collocations/
// synonyms/example bank — only what the learner captured), so they get
// their own card rather than being forced through LexiconEntryCard.
export function ManualSelectionCard({
  selection,
  isSaved,
  paragraphLabel,
  passageNumber,
  showDeleteAction,
  showEditNoteAction,
  onToggleSave,
  onDelete,
  onUpdateNote,
  sourceLabel,
}: {
  selection: ManualLexiconSelection;
  isSaved: boolean;
  paragraphLabel: string | null;
  /** Only passed in the My Lexicon tab — see the same prop on
   * LexiconEntryCard for why. */
  passageNumber?: number;
  /** Delete is only ever offered from the Manual Selections source tab —
   * never from My Lexicon, where the only action is Remove. */
  showDeleteAction: boolean;
  /** Same gating as showDeleteAction — editing a note is source-tab
   * management, not something My Lexicon (a read-only view of the saved
   * state) offers for MVP. */
  showEditNoteAction: boolean;
  onToggleSave: (selection: ManualLexiconSelection) => void;
  onDelete?: (selection: ManualLexiconSelection) => void;
  onUpdateNote?: (selection: ManualLexiconSelection, note: string) => void;
  /** RD-09: presentation-only override for the "Manual Selection"
   * badge/meta text, used verbatim in both places when provided. Omit
   * entirely (as every Study Mode call site still does) to keep the exact
   * existing "Manual selection" / "Manual Selection" copy unchanged — this
   * never touches selection.source or any stored field. Review's Lexicon
   * workspace passes a neutral override here since this same card there
   * also renders Sentence-Help- and Question-Language-Help-sourced saves,
   * not only literal manual text selections, so "Manual Selection" would
   * misdescribe most of what it shows. */
  sourceLabel?: string;
}) {
  const [isEditingNote, setIsEditingNote] = useState(false);
  const [draftNote, setDraftNote] = useState(selection.note ?? "");

  function handleDeleteClick() {
    if (!onDelete) return;

    const confirmed = window.confirm(
      `Delete "${selection.selectedText}" from Manual Selections? This cannot be undone.`,
    );

    if (confirmed) onDelete(selection);
  }

  function handleStartEditingNote() {
    setDraftNote(selection.note ?? "");
    setIsEditingNote(true);
  }

  function handleSaveNoteClick() {
    const trimmedNote = draftNote.trim();

    if (!trimmedNote || !onUpdateNote) return;

    onUpdateNote(selection, trimmedNote);
    setIsEditingNote(false);
  }

  function handleNoteEditKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleSaveNoteClick();
    } else if (event.key === "Escape") {
      event.preventDefault();
      // Stops the native event from reaching the modal's own window-level
      // Escape handler — otherwise canceling a note edit would also close
      // the whole Lexicon modal.
      event.stopPropagation();
      setIsEditingNote(false);
    }
  }

  return (
    <article className={styles.lexiconCard}>
      <div className={styles.lexiconCardHeadRow}>
        <div className={styles.lexiconCardTitleBlock}>
          <h3 className={styles.detailTitle}>{selection.selectedText}</h3>
          <p className={styles.detailMeta}>
            {sourceLabel ?? "Manual selection"}
            {paragraphLabel ? ` · ${paragraphLabel}` : ""}
            {passageNumber ? ` · Passage ${passageNumber}` : ""}
          </p>
        </div>

        <div className={styles.lexiconCardActionCluster}>
          <CopyTextButton text={selection.selectedText} />

          {isSaved ? (
            <button
              type="button"
              className={styles.lexiconRemoveButton}
              onClick={() => onToggleSave(selection)}
            >
              Remove
            </button>
          ) : (
            <button
              type="button"
              className={styles.lexiconSaveButton}
              onClick={() => onToggleSave(selection)}
            >
              Save
            </button>
          )}
        </div>
      </div>

      <div className={styles.lexiconCardHeadRow}>
        <span
          className={`${styles.lexiconHighlightBadge} ${styles.manualSelectionBadge}`}
        >
          {sourceLabel ?? "Manual Selection"}
        </span>

        {!isSaved ? (
          <span className={styles.notSavedBadge}>Not saved</span>
        ) : null}
      </div>

      <div className={styles.detailGrid}>
        <Field label="Context sentence">{selection.contextSentence}</Field>
        {!isEditingNote ? (
          <Field label="Note">{selection.note || "No note yet"}</Field>
        ) : null}
      </div>

      {isEditingNote ? (
        <div className={styles.manualSelectionNoteEditRow}>
          <input
            type="text"
            className={styles.manualSelectionNoteEditInput}
            value={draftNote}
            onChange={(event) => setDraftNote(event.target.value)}
            onKeyDown={handleNoteEditKeyDown}
            aria-label="Edit note or meaning"
            autoFocus
          />

          <button
            type="button"
            className={styles.manualSelectionSaveNoteButton}
            onClick={handleSaveNoteClick}
            disabled={!draftNote.trim()}
          >
            Save note
          </button>

          <button
            type="button"
            className={styles.manualSelectionCancelNoteButton}
            onClick={() => setIsEditingNote(false)}
          >
            Cancel
          </button>
        </div>
      ) : null}

      {showEditNoteAction || showDeleteAction ? (
        <div className={styles.manualSelectionActionRow}>
          {showEditNoteAction && !isEditingNote ? (
            <button
              type="button"
              className={styles.manualSelectionEditNoteButton}
              onClick={handleStartEditingNote}
            >
              Edit note
            </button>
          ) : null}

          {showDeleteAction ? (
            <button
              type="button"
              className={styles.manualSelectionDeleteButton}
              onClick={handleDeleteClick}
            >
              Delete
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
