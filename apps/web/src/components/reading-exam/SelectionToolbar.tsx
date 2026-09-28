"use client";

import { useEffect, useRef, useState } from "react";
import styles from "../../styles/readingExam.module.css";
import { NoteDrawer } from "./NoteDrawer";
import type { AttemptAnnotation } from "../../types/learning.types";

type ToolbarPosition = {
  top: number;
  left: number;
};

type HighlightColor = "yellow" | "green" | "blue" | "pink";

type SelectionToolbarProps = {
  lessonId: string;
  disabled?: boolean;
  onCreateAnnotation: (annotation: AttemptAnnotation) => void;
  // RD-21A: lets a sibling surface (Practice's Teacher-Lexicon vocabulary
  // assistance) react to the SAME resolved selection this toolbar already
  // captures, instead of mounting a second, independent mouseup listener
  // that would race this one for the same native selection event.
  onSelectionResolved?: (meta: SelectionMeta) => void;
  onSelectionCleared?: () => void;
  // RD-21A: a CSS selector (e.g. the vocabulary-assist popover's own root
  // class) whose clicks must not be treated as "outside click" dismissal —
  // mirrors the existing selectionToolbar/noteDrawer exclusion below, for a
  // sibling popover this component doesn't own.
  ignoreOutsideClickSelector?: string;
};

// Question Annotation (Task 09): the same capture pipeline now serves two
// annotatable surfaces — the existing passage paragraphs
// (data-passage-paragraph/data-passage-text) and the new question regions
// (data-question-region, rendered by QuestionAnnotationText). `target`
// records which surface matched and carries just enough identity to build
// the right AttemptAnnotation shape in createAnnotation below; the shared
// offset/word-boundary/tree-walking machinery is untouched and does not
// know or care which surface it ran against.
export type SelectionTarget =
  | { scope: "PASSAGE"; paragraphId: string }
  | { scope: "GROUP_INSTRUCTION"; groupId: string }
  | { scope: "GROUP_OPTION"; groupId: string; optionKey: string }
  | { scope: "QUESTION_STEM"; questionId: number }
  | { scope: "ANSWER_OPTION"; questionId: number; optionKey: string };

export type SelectionMeta = {
  selectedText: string;
  startOffset: number;
  endOffset: number;
  rect: DOMRect;
  target: SelectionTarget;
};

export function SelectionToolbar({
  lessonId,
  disabled = false,
  onCreateAnnotation,
  onSelectionResolved,
  onSelectionCleared,
  ignoreOutsideClickSelector,
}: SelectionToolbarProps) {
  const selectionMetaRef = useRef<SelectionMeta | null>(null);
  const noteValueRef = useRef("");

  const [selectedText, setSelectedText] = useState("");
  const [position, setPosition] = useState<ToolbarPosition | null>(null);
  const [isNoteDrawerOpen, setIsNoteDrawerOpen] = useState(false);
  const [noteValue, setNoteValue] = useState("");

  function updateNoteValue(value: string) {
    noteValueRef.current = value;
    setNoteValue(value);
  }

  function clearBrowserSelection() {
    window.getSelection()?.removeAllRanges();
  }

  function closeToolbarOnly() {
    clearBrowserSelection();

    selectionMetaRef.current = null;
    setSelectedText("");
    setPosition(null);
    onSelectionCleared?.();
  }

  function closeAll() {
    clearBrowserSelection();

    selectionMetaRef.current = null;
    noteValueRef.current = "";

    setSelectedText("");
    setPosition(null);
    setIsNoteDrawerOpen(false);
    setNoteValue("");
    onSelectionCleared?.();
  }

  function isWordBoundary(char: string) {
    return /\s|[.,!?;:()[\]{}"'“”‘’]/.test(char);
  }

  function expandRangeToWordBoundaries(originalRange: Range) {
    const range = originalRange.cloneRange();

    if (range.startContainer.nodeType === Node.TEXT_NODE) {
      const startTextNode = range.startContainer as Text;
      const text = startTextNode.textContent ?? "";

      let startOffset = range.startOffset;

      while (startOffset > 0) {
        const previousChar = text[startOffset - 1];

        if (isWordBoundary(previousChar)) break;

        startOffset -= 1;
      }

      range.setStart(startTextNode, startOffset);
    }

    if (range.endContainer.nodeType === Node.TEXT_NODE) {
      const endTextNode = range.endContainer as Text;
      const text = endTextNode.textContent ?? "";

      let endOffset = range.endOffset;

      while (endOffset < text.length) {
        const nextChar = text[endOffset];

        if (isWordBoundary(nextChar)) break;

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

  // Finds the closest annotatable boundary for one end of a selection —
  // either an existing passage paragraph or a new question region. Both
  // kinds are looked up in a single closest() call so a selection that
  // starts in one and ends in the other (or that starts/ends outside both)
  // is rejected identically to how a cross-paragraph passage selection
  // already was, rather than needing a second, parallel rejection path.
  function findAnnotatableBoundary(container: Node): HTMLElement | null {
    const element =
      container.nodeType === Node.TEXT_NODE
        ? container.parentElement
        : (container as HTMLElement | null);

    if (!element) return null;

    return element.closest(
      '[data-passage-paragraph="true"], [data-question-region="true"]',
    ) as HTMLElement | null;
  }

  function resolveSelectionTarget(boundary: HTMLElement): SelectionTarget | null {
    if (boundary.dataset.questionRegion === "true") {
      const regionKind = boundary.dataset.questionRegionKind;
      const questionIdRaw = boundary.dataset.questionId;
      const groupId = boundary.dataset.questionGroupId;
      const optionKey = boundary.dataset.questionOptionKey;

      if (regionKind === "instruction" && groupId) {
        return { scope: "GROUP_INSTRUCTION", groupId };
      }

      if (regionKind === "group-option" && groupId && optionKey) {
        return { scope: "GROUP_OPTION", groupId, optionKey };
      }

      if (regionKind === "stem" && questionIdRaw) {
        return { scope: "QUESTION_STEM", questionId: Number(questionIdRaw) };
      }

      if (regionKind === "option" && questionIdRaw && optionKey) {
        return {
          scope: "ANSWER_OPTION",
          questionId: Number(questionIdRaw),
          optionKey,
        };
      }

      return null;
    }

    const paragraphId = boundary.dataset.paragraphId;

    if (!paragraphId) return null;

    return { scope: "PASSAGE", paragraphId };
  }

  function getSelectionMeta(range: Range): SelectionMeta | null {
    const startBoundary = findAnnotatableBoundary(range.startContainer);
    const endBoundary = findAnnotatableBoundary(range.endContainer);

    if (!startBoundary || !endBoundary) return null;
    if (startBoundary !== endBoundary) return null;

    const target = resolveSelectionTarget(startBoundary);

    if (!target) return null;

    // A question region IS its own plain-text root (each region is a
    // single bounded span — one instruction, one stem, one option — with
    // nothing else inside it that needs excluding beyond the same
    // data-annotation-ui="true" decorations the passage side already
    // skips). A passage paragraph keeps its existing, separate
    // data-passage-text lookup, unchanged.
    const textRoot =
      target.scope === "PASSAGE"
        ? (startBoundary.querySelector(
            '[data-passage-text="true"]',
          ) as HTMLElement | null)
        : startBoundary;

    if (!textRoot) return null;

    const startOffset = getPlainTextOffset(
      textRoot,
      range.startContainer,
      range.startOffset,
    );

    const endOffset = getPlainTextOffset(
      textRoot,
      range.endContainer,
      range.endOffset,
    );

    if (startOffset === -1 || endOffset === -1) return null;

    const normalizedStart = Math.min(startOffset, endOffset);
    const normalizedEnd = Math.max(startOffset, endOffset);

    if (normalizedStart === normalizedEnd) return null;

    const containerText = getPlainTextFromRoot(textRoot);
    const selectedTextFromOffsets = containerText
      .slice(normalizedStart, normalizedEnd)
      .trim();

    if (!selectedTextFromOffsets) return null;

    return {
      selectedText: selectedTextFromOffsets,
      startOffset: normalizedStart,
      endOffset: normalizedEnd,
      rect: range.getBoundingClientRect(),
      target,
    };
  }

  function createAnnotation(
    type: "HIGHLIGHT" | "NOTE",
    color?: HighlightColor,
    noteText?: string,
  ) {
    const selectionMeta = selectionMetaRef.current;

    if (disabled) return;
    if (!selectionMeta) return;
    if (!selectionMeta.selectedText.trim()) return;

    const base = {
      id: `annotation-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      // Draft-phase attempts have no stable identity yet — a real
      // attemptId is only ever generated at submit time (see
      // ReadingExamPage's createSubmittedAttempt) and re-threading one
      // back through the whole draft lifecycle is a broader
      // attempt-lifecycle change than Question Annotation needs. See the
      // Task 09 final report for why this placeholder is intentionally
      // left as-is here.
      attemptId: "draft-attempt",
      lessonId,
      skill: "READING" as const,
      type,
      selectedText: selectionMeta.selectedText.trim(),
      color,
      noteText,
      createdAt: new Date().toISOString(),
    };

    if (selectionMeta.target.scope === "PASSAGE") {
      onCreateAnnotation({
        ...base,
        paragraphId: selectionMeta.target.paragraphId,
        startOffset: selectionMeta.startOffset,
        endOffset: selectionMeta.endOffset,
      });
      return;
    }

    const { target } = selectionMeta;
    const { startOffset, endOffset } = selectionMeta;

    const questionTarget =
      target.scope === "GROUP_INSTRUCTION"
        ? {
            scope: target.scope,
            groupId: target.groupId,
            startOffset,
            endOffset,
          }
        : target.scope === "GROUP_OPTION"
          ? {
              scope: target.scope,
              groupId: target.groupId,
              optionKey: target.optionKey,
              startOffset,
              endOffset,
            }
          : target.scope === "QUESTION_STEM"
            ? {
                scope: target.scope,
                questionId: target.questionId,
                startOffset,
                endOffset,
              }
            : {
                scope: target.scope,
                questionId: target.questionId,
                optionKey: target.optionKey,
                startOffset,
                endOffset,
              };

    onCreateAnnotation({
      ...base,
      questionTarget,
    });
  }

  useEffect(() => {
    function handleMouseDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;

      if (!target) return;

      const clickedToolbar = target.closest(`.${styles.selectionToolbar}`);
      const clickedDrawer = target.closest(`.${styles.noteDrawer}`);
      const clickedIgnored =
        ignoreOutsideClickSelector &&
        target.closest(ignoreOutsideClickSelector);

      if (clickedToolbar || clickedDrawer || clickedIgnored) return;

      if (isNoteDrawerOpen) {
        saveNoteAndClose();
        return;
      }

      if (position) {
        closeAll();
      }
    }

    document.addEventListener("mousedown", handleMouseDown);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [position, isNoteDrawerOpen, ignoreOutsideClickSelector]);

  useEffect(() => {
    function handleMouseUp(event: MouseEvent) {
      if (disabled) return;

      window.setTimeout(() => {
        const target = event.target as HTMLElement | null;
        const examRoot = document.getElementById("exam-reading-root");

        if (!target || !examRoot) return;

        const clickedToolbar = target.closest(`.${styles.selectionToolbar}`);
        const clickedDrawer = target.closest(`.${styles.noteDrawer}`);
        const clickedIgnored =
          ignoreOutsideClickSelector &&
          target.closest(ignoreOutsideClickSelector);

        if (clickedToolbar || clickedDrawer || clickedIgnored) return;

        const selection = window.getSelection();

        if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
          return;
        }

        const rawRange = selection.getRangeAt(0);

        if (!examRoot.contains(rawRange.commonAncestorContainer)) {
          return;
        }

        const expandedRange = expandRangeToWordBoundaries(rawRange);
        const selectionMeta = getSelectionMeta(expandedRange);

        if (!selectionMeta) return;

        selection.removeAllRanges();
        selection.addRange(expandedRange);

        selectionMetaRef.current = selectionMeta;

        setSelectedText(selectionMeta.selectedText);
        updateNoteValue("");
        setIsNoteDrawerOpen(false);

        setPosition({
          top: selectionMeta.rect.top - 58,
          left: selectionMeta.rect.left + selectionMeta.rect.width / 2,
        });

        onSelectionResolved?.(selectionMeta);
      }, 0);
    }

    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [disabled, onSelectionResolved, ignoreOutsideClickSelector]);

  function applyHighlight(color: HighlightColor) {
    createAnnotation("HIGHLIGHT", color);
    closeToolbarOnly();
  }

  function openNoteDrawer() {
    if (disabled) return;
    if (!selectionMetaRef.current) return;

    updateNoteValue("");
    setIsNoteDrawerOpen(true);
  }

  function persistNote() {
    const note = noteValueRef.current.trim();

    if (!note) return;

    createAnnotation("NOTE", "blue", note);
  }

  function saveNoteAndClose() {
    persistNote();
    closeAll();
  }

  const canRemoveNote = false;

  return (
    <>
      {position && !disabled && (
        <div
          className={styles.selectionToolbar}
          style={{
            top: position.top,
            left: position.left,
          }}
          onMouseDown={(event) => event.preventDefault()}
        >
          <span className={styles.selectionPreview}>{selectedText}</span>

          <button
            type="button"
            className={`${styles.colorButton} ${styles.colorYellow}`}
            onClick={() => applyHighlight("yellow")}
            aria-label="Đánh dấu màu vàng"
          />

          <button
            type="button"
            className={`${styles.colorButton} ${styles.colorGreen}`}
            onClick={() => applyHighlight("green")}
            aria-label="Đánh dấu màu xanh lá"
          />

          <button
            type="button"
            className={`${styles.colorButton} ${styles.colorBlue}`}
            onClick={() => applyHighlight("blue")}
            aria-label="Đánh dấu màu xanh dương"
          />

          <button
            type="button"
            className={`${styles.colorButton} ${styles.colorPink}`}
            onClick={() => applyHighlight("pink")}
            aria-label="Đánh dấu màu hồng"
          />

          <button
            type="button"
            className={styles.noteButton}
            onClick={openNoteDrawer}
          >
            Ghi chú
          </button>

          <button
            type="button"
            className={styles.closeSelectionButton}
            onClick={closeAll}
          >
            ×
          </button>
        </div>
      )}

      <NoteDrawer
        isOpen={isNoteDrawerOpen && !disabled}
        selectedText={selectedText}
        noteValue={noteValue}
        canRemoveNote={canRemoveNote}
        onNoteChange={updateNoteValue}
        onSave={saveNoteAndClose}
        onRemoveNote={closeAll}
        onClose={closeAll}
      />
    </>
  );
}