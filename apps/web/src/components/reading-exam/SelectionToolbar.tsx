"use client";

import { useEffect, useRef, useState } from "react";
import styles from "../../styles/readingExam.module.css";
import { NoteDrawer } from "./NoteDrawer";
import type { AttemptAnnotation } from "../../types/learning.types";
import { addManualLexiconSelection } from "../../storage/reading-study/manualLexiconStorage";

type ToolbarPosition = {
  top: number;
  left: number;
};

type HighlightColor = "yellow" | "green" | "blue" | "pink";

type SelectionToolbarProps = {
  lessonId: string;
  disabled?: boolean;
  onCreateAnnotation: (annotation: AttemptAnnotation) => void;
};

type SelectionMeta = {
  selectedText: string;
  paragraphId: string;
  startOffset: number;
  endOffset: number;
  rect: DOMRect;
};

export function SelectionToolbar({
  lessonId,
  disabled = false,
  onCreateAnnotation,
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
  }

  function closeAll() {
    clearBrowserSelection();

    selectionMetaRef.current = null;
    noteValueRef.current = "";

    setSelectedText("");
    setPosition(null);
    setIsNoteDrawerOpen(false);
    setNoteValue("");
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

  function getSelectionMeta(range: Range): SelectionMeta | null {
    const startElement =
      range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement | null);

    const endElement =
      range.endContainer.nodeType === Node.TEXT_NODE
        ? range.endContainer.parentElement
        : (range.endContainer as HTMLElement | null);

    if (!startElement || !endElement) return null;

    const startParagraph = startElement.closest(
      '[data-passage-paragraph="true"]',
    ) as HTMLElement | null;

    const endParagraph = endElement.closest(
      '[data-passage-paragraph="true"]',
    ) as HTMLElement | null;

    if (!startParagraph || !endParagraph) return null;
    if (startParagraph !== endParagraph) return null;

    const passageTextRoot = startParagraph.querySelector(
      '[data-passage-text="true"]',
    ) as HTMLElement | null;

    if (!passageTextRoot) return null;

    const paragraphId = startParagraph.dataset.paragraphId;

    if (!paragraphId) return null;

    const startOffset = getPlainTextOffset(
      passageTextRoot,
      range.startContainer,
      range.startOffset,
    );

    const endOffset = getPlainTextOffset(
      passageTextRoot,
      range.endContainer,
      range.endOffset,
    );

    if (startOffset === -1 || endOffset === -1) return null;

    const normalizedStart = Math.min(startOffset, endOffset);
    const normalizedEnd = Math.max(startOffset, endOffset);

    if (normalizedStart === normalizedEnd) return null;

    const paragraphText = getPlainTextFromRoot(passageTextRoot);
    const selectedTextFromOffsets = paragraphText
      .slice(normalizedStart, normalizedEnd)
      .trim();

    if (!selectedTextFromOffsets) return null;

    return {
      selectedText: selectedTextFromOffsets,
      paragraphId,
      startOffset: normalizedStart,
      endOffset: normalizedEnd,
      rect: range.getBoundingClientRect(),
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

    if (type === "NOTE" && noteText) {
      addManualLexiconSelection({
        lessonId,
        passageNumber: 1,
        paragraphId: selectionMeta.paragraphId,
        selectedText: selectionMeta.selectedText.trim(),
        contextSentence: selectionMeta.selectedText.trim(),
        note: noteText,
        startOffset: selectionMeta.startOffset,
        endOffset: selectionMeta.endOffset,
      });
    }

    onCreateAnnotation({
      id: `annotation-${Date.now()}-${Math.random().toString(16).slice(2)}`,
      attemptId: "draft-attempt",
      lessonId,
      skill: "READING",
      type,
      selectedText: selectionMeta.selectedText.trim(),
      color,
      noteText,
      paragraphId: selectionMeta.paragraphId,
      startOffset: selectionMeta.startOffset,
      endOffset: selectionMeta.endOffset,
      createdAt: new Date().toISOString(),
    });
  }

  useEffect(() => {
    function handleMouseDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;

      if (!target) return;

      const clickedToolbar = target.closest(`.${styles.selectionToolbar}`);
      const clickedDrawer = target.closest(`.${styles.noteDrawer}`);

      if (clickedToolbar || clickedDrawer) return;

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
  }, [position, isNoteDrawerOpen]);

  useEffect(() => {
    function handleMouseUp(event: MouseEvent) {
      if (disabled) return;

      window.setTimeout(() => {
        const target = event.target as HTMLElement | null;
        const examRoot = document.getElementById("exam-reading-root");

        if (!target || !examRoot) return;

        const clickedToolbar = target.closest(`.${styles.selectionToolbar}`);
        const clickedDrawer = target.closest(`.${styles.noteDrawer}`);

        if (clickedToolbar || clickedDrawer) return;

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
      }, 0);
    }

    document.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [disabled]);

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
            aria-label="Highlight yellow"
          />

          <button
            type="button"
            className={`${styles.colorButton} ${styles.colorGreen}`}
            onClick={() => applyHighlight("green")}
            aria-label="Highlight green"
          />

          <button
            type="button"
            className={`${styles.colorButton} ${styles.colorBlue}`}
            onClick={() => applyHighlight("blue")}
            aria-label="Highlight blue"
          />

          <button
            type="button"
            className={`${styles.colorButton} ${styles.colorPink}`}
            onClick={() => applyHighlight("pink")}
            aria-label="Highlight pink"
          />

          <button
            type="button"
            className={styles.noteButton}
            onClick={openNoteDrawer}
          >
            Note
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