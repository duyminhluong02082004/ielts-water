"use client";

import { useEffect, useState } from "react";
import { splitParagraphSentences } from "../../lib/reading/sentenceBreakdownIntegrity";
import { computePopoverPlacement } from "../../lib/reading-exam/popoverPlacement";
import { resolveEditedSelectionRange } from "../../lib/reading-study/manualSelectionOffsets";
import type { UseReviewManualLexiconSelectionsResult } from "../../lib/reading-exam/useReviewManualLexiconSelections";
import { resolveQuestionSelectionTarget } from "../../lib/reading-exam/questionSelectionBoundary";
import {
  PassageSelectionPopover,
  type PendingManualSelection,
} from "../reading-study/PassageSelectionPopover";
import { SavedManualNotePopover } from "../reading-study/SavedManualNotePopover";

// Post-submit vocabulary capture, deliberately separate from
// SelectionToolbar (evidence highlight/note annotations). Evidence
// annotation is an answering-workflow concern that stays disabled after
// submit; vocabulary capture is a learner study artifact that should be
// enabled after submit. Keeping the two toolbars/handlers apart avoids one
// component juggling two unrelated "what does a text selection mean" modes.
//
// Reuses PassagePanel's own DOM markers (data-passage-paragraph /
// data-paragraph-id / data-passage-text) and the same word-boundary +
// plain-text-offset walk SelectionToolbar already uses for that DOM shape
// — Study Mode's equivalent capture code targets a different DOM
// convention (data-passage-number on the paragraph itself, no separate
// text root) and can't be reused unmodified here. Saving writes straight
// into the existing canonical ManualLexiconSelection + SavedLexiconItem
// storage (upsertSavedLexiconItem only — never a UserVocabPack), the same
// storage Study Mode's Manual Selection already uses, so My Lexicon stays
// a single, unified destination.
//
// RD-06: capture now only fires while `isCaptureModeOn` is true (a
// learner-facing toggle owned by the page, default OFF) — text selection no
// longer always means vocabulary-save intent. The `selections` list, the
// existing-selection popover, and every mutation now come from
// useReviewManualLexiconSelections, shared with the sibling PassagePanel via
// the parent page so the two can agree on what's saved and what's currently
// open without either being the other's parent.
//
// Batch 4: this remains the ONE mouseup listener for canonical Review
// vocabulary capture — question-side capture is added as a second branch
// inside it, not a second competing document listener. A single combined
// boundary lookup (data-passage-paragraph OR data-question-region,
// mirroring SelectionToolbar's own findAnnotatableBoundary/
// resolveSelectionTarget pattern) decides which branch a selection belongs
// to and enforces "start and end must resolve to the same boundary" for
// both kinds uniformly — see findSelectionBoundary below. Question-region
// offsets are walked directly off the region's own DOM text (it is already
// its own text root — see QuestionAnnotationText — and already excludes
// data-annotation-ui="true" descendants, so an already-revealed Language
// Help meaning or the Language Help trigger button itself can never be
// captured as vocabulary text). GROUP_INSTRUCTION regions and every other
// unsupported region (completion prose, Evidence, Review analysis,
// Question-Type Guidance) simply resolve to no target and produce no
// popover — the same silent-reject behavior as any other unsupported
// selection, not a special case.

type ReviewParagraph = {
  id: string;
  text: string;
  passageNumber?: number;
};

type ReviewVocabularySelectionProps = {
  lessonId: string;
  rootId: string;
  paragraphs: ReviewParagraph[];
  isCaptureModeOn: boolean;
  manualLexicon: UseReviewManualLexiconSelectionsResult;
};

const WORD_CHAR_PATTERN = /[\p{L}\p{N}'’-]/u;

function isWordChar(char: string | undefined) {
  return Boolean(char) && WORD_CHAR_PATTERN.test(char as string);
}

function isWordBoundaryChar(char: string) {
  return /\s|[.,!?;:()[\]{}"'“”‘’]/.test(char);
}

function expandRangeToWordBoundaries(originalRange: Range) {
  const range = originalRange.cloneRange();

  if (range.startContainer.nodeType === Node.TEXT_NODE) {
    const startTextNode = range.startContainer as Text;
    const text = startTextNode.textContent ?? "";
    let startOffset = range.startOffset;

    while (startOffset > 0 && !isWordBoundaryChar(text[startOffset - 1])) {
      startOffset -= 1;
    }

    range.setStart(startTextNode, startOffset);
  }

  if (range.endContainer.nodeType === Node.TEXT_NODE) {
    const endTextNode = range.endContainer as Text;
    const text = endTextNode.textContent ?? "";
    let endOffset = range.endOffset;

    while (endOffset < text.length && !isWordBoundaryChar(text[endOffset])) {
      endOffset += 1;
    }

    range.setEnd(endTextNode, endOffset);
  }

  return range;
}

// Batch 4: single combined boundary lookup, mirroring SelectionToolbar's
// findAnnotatableBoundary — one closest() call recognizing either a passage
// paragraph or a question region, so "start and end must resolve to the
// same boundary" (Batch 4's cross-region rejection rule) is enforced
// identically for passage-vs-passage, question-vs-question, and
// passage-vs-question crossings, with no separate rejection path per kind.
function findSelectionBoundary(container: Node): HTMLElement | null {
  const element =
    container.nodeType === Node.TEXT_NODE
      ? container.parentElement
      : (container as HTMLElement | null);

  if (!element) return null;

  return element.closest(
    '[data-passage-paragraph="true"], [data-question-region="true"]',
  ) as HTMLElement | null;
}

function shouldIgnoreTextNode(textNode: Text) {
  const parent = textNode.parentElement;

  if (!parent) return false;

  return Boolean(parent.closest('[data-annotation-ui="true"]'));
}

function getPlainTextOffset(
  root: HTMLElement,
  targetNode: Node,
  targetOffset: number,
) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let currentNode = walker.nextNode();

  while (currentNode) {
    const textNode = currentNode as Text;

    if (shouldIgnoreTextNode(textNode)) {
      currentNode = walker.nextNode();
      continue;
    }

    if (textNode === targetNode) {
      return offset + targetOffset;
    }

    offset += textNode.textContent?.length ?? 0;
    currentNode = walker.nextNode();
  }

  return -1;
}

// Batch 4: question regions have no lesson-data equivalent of `paragraph.text`
// readily available in this component (no questions/groups prop — see the
// file-level comment), so their canonical/context text is the region's own
// rendered plain text instead, walked the same way SelectionToolbar already
// does for question annotations — data-annotation-ui="true" descendants
// (the Language Help trigger/meaning) excluded, so occurrence identity
// stays independent of whether Language Help happens to be revealed.
function getPlainTextFromRoot(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  let currentNode = walker.nextNode();

  while (currentNode) {
    const textNode = currentNode as Text;

    if (!shouldIgnoreTextNode(textNode)) {
      text += textNode.textContent ?? "";
    }

    currentNode = walker.nextNode();
  }

  return text;
}

// Only trims an edge that already sits mid-word; never grows onto a whole
// neighboring word that wasn't part of the drag.
function cleanPartialWordSelection({
  text,
  start,
  end,
}: {
  text: string;
  start: number;
  end: number;
}) {
  let cleanedStart = start;
  let cleanedEnd = end;

  while (
    cleanedStart > 0 &&
    isWordChar(text[cleanedStart - 1]) &&
    isWordChar(text[cleanedStart])
  ) {
    cleanedStart -= 1;
  }

  while (
    cleanedEnd < text.length &&
    isWordChar(text[cleanedEnd - 1]) &&
    isWordChar(text[cleanedEnd])
  ) {
    cleanedEnd += 1;
  }

  if (cleanedEnd <= cleanedStart) return null;

  return {
    start: cleanedStart,
    end: cleanedEnd,
    text: text.slice(cleanedStart, cleanedEnd),
  };
}

function getParagraphSentenceSpans(paragraphText: string) {
  const sentences = splitParagraphSentences(paragraphText);
  const spans: { start: number; end: number; text: string }[] = [];
  let cursor = 0;

  sentences.forEach((sentence) => {
    const start = paragraphText.indexOf(sentence, cursor);

    if (start === -1) return;

    const end = start + sentence.length;

    spans.push({ start, end, text: sentence });
    cursor = end;
  });

  return spans;
}

function findContextSentence({
  paragraphId,
  paragraphText,
  start,
  end,
}: {
  paragraphId: string;
  paragraphText: string;
  start: number;
  end: number;
}) {
  const spans = getParagraphSentenceSpans(paragraphText);
  const overlapping = spans.filter(
    (span) => start < span.end && end > span.start,
  );

  if (overlapping.length === 0) {
    return { contextSentence: paragraphText, sentenceId: undefined };
  }

  const sentenceId =
    overlapping.length === 1
      ? `${paragraphId}-sentence-${spans.indexOf(overlapping[0]) + 1}`
      : undefined;

  return {
    contextSentence: overlapping.map((span) => span.text).join(" "),
    sentenceId,
  };
}

const COPIED_FEEDBACK_DURATION_MS = 1200;
const SAVED_FEEDBACK_DURATION_MS = 2600;

export function ReviewVocabularySelection({
  lessonId,
  rootId,
  paragraphs,
  isCaptureModeOn,
  manualLexicon,
}: ReviewVocabularySelectionProps) {
  const [pending, setPending] = useState<PendingManualSelection | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const [copiedFeedbackPosition, setCopiedFeedbackPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);

  const {
    findExactMatch,
    findExactQuestionMatch,
    viewingSelection,
    viewingPlacement,
    openSelectionPopover,
    closeSelectionPopover,
    addSelection,
    updateSelectionNote,
    deleteSelection,
  } = manualLexicon;

  // Selecting normally (capture mode OFF, or a click rather than a drag)
  // must never leave a stale popover open — most relevantly right when the
  // learner flips the toggle off mid-flow. This covers both popovers: a
  // pending new-selection draft (setPending) and an already-open saved-
  // selection View/Edit/Delete popover (closeSelectionPopover) — otherwise
  // the latter could stay visible even after every passage mark just
  // disappeared. closeSelectionPopover only clears view-state (which
  // selection id is open, its screen placement); it never touches saved
  // data.
  useEffect(() => {
    if (!isCaptureModeOn) {
      setPending(null);
      closeSelectionPopover();
    }
  }, [isCaptureModeOn, closeSelectionPopover]);

  useEffect(() => {
    if (!savedFeedback) return;

    const timeoutId = window.setTimeout(
      () => setSavedFeedback(null),
      SAVED_FEEDBACK_DURATION_MS,
    );

    return () => window.clearTimeout(timeoutId);
  }, [savedFeedback]);

  useEffect(() => {
    if (!copiedFeedbackPosition) return;

    const timeoutId = window.setTimeout(
      () => setCopiedFeedbackPosition(null),
      COPIED_FEEDBACK_DURATION_MS,
    );

    return () => window.clearTimeout(timeoutId);
  }, [copiedFeedbackPosition]);

  useEffect(() => {
    if (!isCaptureModeOn) return;

    function handleMouseUp(event: MouseEvent) {
      window.setTimeout(() => {
        const target = event.target as HTMLElement | null;
        const root = document.getElementById(rootId);

        if (!target || !root) return;

        if (target.closest('[role="dialog"]')) return;

        const selection = window.getSelection();

        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
          return;
        }

        const rawRange = selection.getRangeAt(0);

        if (!root.contains(rawRange.commonAncestorContainer)) return;

        const expandedRange = expandRangeToWordBoundaries(rawRange);

        const startBoundary = findSelectionBoundary(expandedRange.startContainer);
        const endBoundary = findSelectionBoundary(expandedRange.endContainer);

        // Batch 4: enforced uniformly for both boundary kinds — a drag that
        // starts and ends in different regions (stem -> option, option ->
        // another option, question -> another question, passage -> question,
        // or anything unrecognized) silently produces no popover, exactly
        // like the pre-Batch-4 cross-paragraph rejection did.
        if (!startBoundary || !endBoundary || startBoundary !== endBoundary) {
          return;
        }

        const rect = expandedRange.getBoundingClientRect();

        // Batch 4: question-region branch. Only reached for the three
        // locked-scope regions QuestionAnnotationText actually stamps with
        // data-question-region-kind values this component's target resolver
        // recognizes (stem / option / group-option) — an instruction region,
        // or any text with no region at all (completion prose, Evidence,
        // Review analysis, Question-Type Guidance), never reaches this
        // branch to begin with, so no fabricated capture is possible there.
        if (startBoundary.dataset.questionRegion === "true") {
          const baseTarget = resolveQuestionSelectionTarget(startBoundary);

          if (!baseTarget) return;

          const rawStart = getPlainTextOffset(
            startBoundary,
            expandedRange.startContainer,
            expandedRange.startOffset,
          );
          const rawEnd = getPlainTextOffset(
            startBoundary,
            expandedRange.endContainer,
            expandedRange.endOffset,
          );

          if (rawStart === -1 || rawEnd === -1) return;

          const normalizedStart = Math.min(rawStart, rawEnd);
          const normalizedEnd = Math.max(rawStart, rawEnd);

          if (normalizedStart === normalizedEnd) return;

          const regionText = getPlainTextFromRoot(startBoundary);

          const cleaned = cleanPartialWordSelection({
            text: regionText,
            start: normalizedStart,
            end: normalizedEnd,
          });

          if (!cleaned || !cleaned.text.trim()) return;

          if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
            navigator.clipboard
              .writeText(cleaned.text)
              .then(() => {
                setCopiedFeedbackPosition({ top: rect.top, left: rect.left });
              })
              .catch(() => {
                // Clipboard permission/context can fail silently — the save
                // flow below must still work.
              });
          }

          const target = {
            ...baseTarget,
            startOffset: cleaned.start,
            endOffset: cleaned.end,
          };

          // Batch 4 duplicate handling: semantic-target + offset equality
          // (see doesQuestionLexiconTargetMatch), never selectedText — the
          // question-side counterpart to the passage exact-match lookup
          // below.
          const existingMatch = findExactQuestionMatch(target);

          if (existingMatch) {
            openSelectionPopover(existingMatch, {
              top: rect.top,
              bottom: rect.bottom,
              left: rect.left,
            });
            window.getSelection()?.removeAllRanges();
            return;
          }

          const placement = computePopoverPlacement(rect);

          setPending({
            key: `question-${JSON.stringify(baseTarget)}-${cleaned.start}-${cleaned.end}-${Date.now()}`,
            top: placement.top,
            left: placement.left,
            isDocked: placement.isDocked,
            selectedText: cleaned.text,
            // Batch 4: the full canonical region text, not a sentence
            // extraction — question regions have no "sentence" concept, and
            // are already short enough (one stem, one option) that the
            // whole region is the useful context.
            contextSentence: regionText,
            source: "QUESTION",
            questionTarget: baseTarget,
            startOffset: cleaned.start,
            endOffset: cleaned.end,
          });

          return;
        }

        // Passage branch — unchanged from pre-Batch-4 behavior.
        const startParagraph = startBoundary;
        const paragraphId = startParagraph.dataset.paragraphId;

        if (!paragraphId) return;

        const paragraph = paragraphs.find((item) => item.id === paragraphId);

        if (!paragraph) return;

        const textRoot = startParagraph.querySelector(
          '[data-passage-text="true"]',
        ) as HTMLElement | null;

        if (!textRoot) return;

        const rawStart = getPlainTextOffset(
          textRoot,
          expandedRange.startContainer,
          expandedRange.startOffset,
        );
        const rawEnd = getPlainTextOffset(
          textRoot,
          expandedRange.endContainer,
          expandedRange.endOffset,
        );

        if (rawStart === -1 || rawEnd === -1) return;

        const normalizedStart = Math.min(rawStart, rawEnd);
        const normalizedEnd = Math.max(rawStart, rawEnd);

        if (normalizedStart === normalizedEnd) return;

        const cleaned = cleanPartialWordSelection({
          text: paragraph.text,
          start: normalizedStart,
          end: normalizedEnd,
        });

        if (!cleaned || !cleaned.text.trim()) return;

        // RD-06 quick-copy: fire-and-forget, never blocks the popover from
        // opening below. Only ever attempted while capture mode is ON and
        // only for a valid selection — never on a plain OFF-mode selection.
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          navigator.clipboard
            .writeText(cleaned.text)
            .then(() => {
              setCopiedFeedbackPosition({ top: rect.top, left: rect.left });
            })
            .catch(() => {
              // Clipboard permission/context can fail silently (e.g. an
              // insecure context, or a browser that gates it further) —
              // the save flow below must still work.
            });
        }

        // RD-06 duplicate handling: an exact-range match on an already
        // saved occurrence surfaces the existing entry instead of starting
        // a new capture — occurrence-aware (paragraphId + offsets), not
        // string equality, so the same phrase at a different occurrence is
        // never treated as a duplicate.
        const existingMatch = findExactMatch(
          paragraphId,
          cleaned.start,
          cleaned.end,
        );

        if (existingMatch) {
          openSelectionPopover(existingMatch, {
            top: rect.top,
            bottom: rect.bottom,
            left: rect.left,
          });
          window.getSelection()?.removeAllRanges();
          return;
        }

        const { contextSentence, sentenceId } = findContextSentence({
          paragraphId,
          paragraphText: paragraph.text,
          start: cleaned.start,
          end: cleaned.end,
        });

        const placement = computePopoverPlacement(rect);

        setPending({
          key: `${paragraphId}-${cleaned.start}-${cleaned.end}-${Date.now()}`,
          top: placement.top,
          left: placement.left,
          isDocked: placement.isDocked,
          selectedText: cleaned.text,
          contextSentence,
          source: "PASSAGE",
          passageNumber: paragraph.passageNumber ?? 1,
          paragraphId,
          sentenceId,
          startOffset: cleaned.start,
          endOffset: cleaned.end,
        });
      }, 0);
    }

    document.addEventListener("mouseup", handleMouseUp);

    return () => document.removeEventListener("mouseup", handleMouseUp);
  }, [
    rootId,
    paragraphs,
    isCaptureModeOn,
    findExactMatch,
    findExactQuestionMatch,
    openSelectionPopover,
  ]);

  // Manual Selection integrity hardening — this surface shares
  // PassageSelectionPopover's `onAdd: (...) => boolean` contract with
  // Study Mode, and now ALSO shares its re-anchoring behavior via the
  // same resolveEditedSelectionRange helper (never duplicated): an edited
  // selectedText that no longer matches the originally captured span must
  // be re-anchored against the real raw source before saving, or refused
  // rather than persisted with stale/mismatched offsets. Getting `false`
  // back from this function already makes the SHARED popover stay open
  // and show its own re-anchor error — no separate UI needed here.
  //
  // PASSAGE source: the raw source string is `paragraph.text` from the
  // `paragraphs` prop (the same lookup the capture listener above already
  // does). QUESTION source: the raw source string is `pending.contextSentence`
  // itself — for a question region that field is already the FULL raw
  // region text (see the capture listener's own "not a sentence
  // extraction" comment), captured live off the DOM at selection time, so
  // it needs no separate recomputation on a successful re-anchor (the
  // whole region stays the context regardless of exactly where inside it
  // the offsets point).
  function handleAdd({
    selectedText,
    note,
    startOffset,
    endOffset,
  }: {
    selectedText: string;
    note: string;
    startOffset: number;
    endOffset: number;
  }): boolean {
    if (!pending || !note.trim()) return false;

    if (pending.source === "QUESTION") {
      const resolvedRange = resolveEditedSelectionRange({
        paragraphText: pending.contextSentence,
        editedText: selectedText,
        originalStartOffset: startOffset,
        originalEndOffset: endOffset,
      });
      if (!resolvedRange) return false;

      const finalSelectedText = pending.contextSentence.slice(
        resolvedRange.startOffset,
        resolvedRange.endOffset,
      );

      addSelection({
        source: "QUESTION",
        questionTarget: {
          ...pending.questionTarget,
          startOffset: resolvedRange.startOffset,
          endOffset: resolvedRange.endOffset,
        },
        selectedText: finalSelectedText,
        contextSentence: pending.contextSentence,
        note,
      });

      setPending(null);
      setSavedFeedback(`Đã lưu “${finalSelectedText}” vào Từ vựng của tôi`);
      window.getSelection()?.removeAllRanges();

      return true;
    }

    const paragraph = paragraphs.find((item) => item.id === pending.paragraphId);
    if (!paragraph) return false;

    const resolvedRange = resolveEditedSelectionRange({
      paragraphText: paragraph.text,
      editedText: selectedText,
      originalStartOffset: startOffset,
      originalEndOffset: endOffset,
    });
    if (!resolvedRange) return false;

    const finalSelectedText = paragraph.text.slice(
      resolvedRange.startOffset,
      resolvedRange.endOffset,
    );

    const { contextSentence, sentenceId } = findContextSentence({
      paragraphId: pending.paragraphId,
      paragraphText: paragraph.text,
      start: resolvedRange.startOffset,
      end: resolvedRange.endOffset,
    });

    addSelection({
      passageNumber: pending.passageNumber,
      paragraphId: pending.paragraphId,
      sentenceId,
      selectedText: finalSelectedText,
      contextSentence,
      note,
      startOffset: resolvedRange.startOffset,
      endOffset: resolvedRange.endOffset,
    });

    setPending(null);
    setSavedFeedback(`Đã lưu “${finalSelectedText}” vào Từ vựng của tôi`);
    window.getSelection()?.removeAllRanges();

    return true;
  }

  function handleCancel() {
    setPending(null);
    window.getSelection()?.removeAllRanges();
  }

  return (
    <>
      {pending ? (
        <PassageSelectionPopover
          key={pending.key}
          pending={pending}
          onAdd={handleAdd}
          onCancel={handleCancel}
        />
      ) : null}

      {viewingSelection && viewingPlacement ? (
        <SavedManualNotePopover
          pending={{
            selection: viewingSelection,
            top: viewingPlacement.top,
            left: viewingPlacement.left,
            isDocked: viewingPlacement.isDocked,
          }}
          onUpdateNote={(selection, note) =>
            updateSelectionNote(selection, note)
          }
          onDelete={(selection) => deleteSelection(selection)}
          onClose={closeSelectionPopover}
        />
      ) : null}

      {copiedFeedbackPosition ? (
        <div
          role="status"
          style={{
            position: "fixed",
            top: Math.max(copiedFeedbackPosition.top - 30, 8),
            left: copiedFeedbackPosition.left,
            zIndex: 130,
            padding: "4px 10px",
            borderRadius: 999,
            background: "#0d9488",
            color: "#ffffff",
            fontSize: 11,
            fontWeight: 800,
            boxShadow: "0 10px 24px rgba(13,148,136,0.3)",
            pointerEvents: "none",
          }}
        >
          Đã sao chép ✓
        </div>
      ) : null}

      {savedFeedback ? (
        <div
          role="status"
          style={{
            position: "fixed",
            left: "50%",
            bottom: 24,
            transform: "translateX(-50%)",
            zIndex: 120,
            background: "#0f172a",
            color: "#ffffff",
            borderRadius: 999,
            padding: "10px 18px",
            fontSize: 13,
            fontWeight: 700,
            boxShadow: "0 12px 30px rgba(15,23,42,0.35)",
          }}
        >
          {savedFeedback}
        </div>
      ) : null}
    </>
  );
}
