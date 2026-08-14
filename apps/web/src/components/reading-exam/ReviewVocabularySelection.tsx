"use client";

import { useEffect, useState } from "react";
import { splitParagraphSentences } from "../../lib/reading/sentenceBreakdownIntegrity";
import { addManualLexiconSelection } from "../../storage/reading-study/manualLexiconStorage";
import { upsertSavedLexiconItem } from "../../storage/reading-study/vocabPackStorage";
import type { ManualLexiconSelection } from "../../types/readingStudy.types";
import {
  PassageSelectionPopover,
  type PendingManualSelection,
} from "../reading-study/PassageSelectionPopover";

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

type ReviewParagraph = {
  id: string;
  text: string;
  passageNumber?: number;
};

type ReviewVocabularySelectionProps = {
  lessonId: string;
  rootId: string;
  paragraphs: ReviewParagraph[];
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

const POPOVER_HEIGHT_ESTIMATE = 300;
const POPOVER_WIDTH_ESTIMATE = 300;
const POPOVER_VIEWPORT_MARGIN = 16;
const NARROW_VIEWPORT_WIDTH = 640;

function computePopoverPlacement(anchorRect: DOMRect) {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  if (viewportWidth <= NARROW_VIEWPORT_WIDTH) {
    return { top: 0, left: 0, isDocked: true };
  }

  const spaceBelow = viewportHeight - anchorRect.bottom;
  const spaceAbove = anchorRect.top;
  const fitsBelow =
    spaceBelow >= POPOVER_HEIGHT_ESTIMATE + POPOVER_VIEWPORT_MARGIN;
  const placeAbove = !fitsBelow && spaceAbove > spaceBelow;

  const rawTop = placeAbove
    ? anchorRect.top - POPOVER_HEIGHT_ESTIMATE - 8
    : anchorRect.bottom + 8;

  const maxTop = Math.max(
    POPOVER_VIEWPORT_MARGIN,
    viewportHeight - POPOVER_HEIGHT_ESTIMATE - POPOVER_VIEWPORT_MARGIN,
  );

  const top = Math.min(Math.max(rawTop, POPOVER_VIEWPORT_MARGIN), maxTop);
  const left = Math.min(
    Math.max(anchorRect.left, POPOVER_VIEWPORT_MARGIN),
    viewportWidth - POPOVER_WIDTH_ESTIMATE - POPOVER_VIEWPORT_MARGIN,
  );

  return { top, left, isDocked: false };
}

export function ReviewVocabularySelection({
  lessonId,
  rootId,
  paragraphs,
}: ReviewVocabularySelectionProps) {
  const [pending, setPending] = useState<PendingManualSelection | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!savedFeedback) return;

    const timeoutId = window.setTimeout(() => setSavedFeedback(null), 2600);

    return () => window.clearTimeout(timeoutId);
  }, [savedFeedback]);

  useEffect(() => {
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

        const startElement =
          expandedRange.startContainer.nodeType === Node.TEXT_NODE
            ? expandedRange.startContainer.parentElement
            : (expandedRange.startContainer as HTMLElement | null);
        const endElement =
          expandedRange.endContainer.nodeType === Node.TEXT_NODE
            ? expandedRange.endContainer.parentElement
            : (expandedRange.endContainer as HTMLElement | null);

        if (!startElement || !endElement) return;

        const startParagraph = startElement.closest(
          '[data-passage-paragraph="true"]',
        ) as HTMLElement | null;
        const endParagraph = endElement.closest(
          '[data-passage-paragraph="true"]',
        ) as HTMLElement | null;

        if (!startParagraph || !endParagraph) return;
        if (startParagraph !== endParagraph) return;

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

        const { contextSentence, sentenceId } = findContextSentence({
          paragraphId,
          paragraphText: paragraph.text,
          start: cleaned.start,
          end: cleaned.end,
        });

        const rect = expandedRange.getBoundingClientRect();
        const placement = computePopoverPlacement(rect);

        setPending({
          key: `${paragraphId}-${cleaned.start}-${cleaned.end}-${Date.now()}`,
          top: placement.top,
          left: placement.left,
          isDocked: placement.isDocked,
          selectedText: cleaned.text,
          contextSentence,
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
  }, [rootId, paragraphs]);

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
  }) {
    if (!pending || !note.trim()) return;

    const selection: ManualLexiconSelection = addManualLexiconSelection({
      lessonId,
      passageNumber: pending.passageNumber,
      paragraphId: pending.paragraphId,
      sentenceId: pending.sentenceId,
      selectedText,
      contextSentence: pending.contextSentence,
      note,
      startOffset,
      endOffset,
    });

    upsertSavedLexiconItem({ entryId: selection.id, lessonId });

    setPending(null);
    setSavedFeedback(`Saved “${selectedText}” to My Lexicon`);
    window.getSelection()?.removeAllRanges();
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
