import { useEffect } from "react";
import type React from "react";
import type { AttemptAnnotation } from "../../types/learning.types";
import styles from "../../styles/readingExam.module.css";

type Paragraph = {
  id: string;
  titleEn: string;
  titleVi: string;
  text: string;
};

type ActiveEvidence = {
  text: string;
  questionId: number;
  questionNumber: number;
};

type AnnotationSelectionPayload = {
  annotationId: string;
  rect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
};

// Practice Assist Credits (Practice pre-submit only). A paragraph with no
// authored Practice Gist simply has no entry here — PassagePanel never
// invents a control for it. `isRevealed` is the persisted, never-re-charged
// entitlement; `isExpanded` is purely local UI state (collapse/reopen are
// always free once revealed).
export type ParagraphGistHint = {
  paragraphId: string;
  gistEn: string;
  gistVi: string;
  cost: number;
  isRevealed: boolean;
  isExpanded: boolean;
  canAfford: boolean;
};

type PassagePanelProps = {
  paragraphs: Paragraph[];
  activeEvidence?: ActiveEvidence | null;
  readOnly?: boolean;
  savedAnnotations?: AttemptAnnotation[];
  showSavedAnnotations?: boolean;
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: AnnotationSelectionPayload) => void;
  onClearSelectedAnnotation?: () => void;
  paragraphGistHints?: ParagraphGistHint[];
  onRequestParagraphGist?: (paragraphId: string) => void;
  onToggleParagraphGist?: (paragraphId: string) => void;
};

type TextRange = {
  start: number;
  end: number;
  type: "evidence" | "highlight" | "note";
  color?: AttemptAnnotation["color"];
  noteText?: string;
  text: string;
  annotationId?: string;
};

function paragraphContainsEvidence(
  text: string,
  activeEvidence?: ActiveEvidence | null,
) {
  if (!activeEvidence?.text.trim()) return false;

  return text
    .toLowerCase()
    .includes(activeEvidence.text.trim().toLowerCase());
}

function getAnnotationClass(color?: AttemptAnnotation["color"]) {
  if (color === "green") return styles.savedHighlightGreen;
  if (color === "blue") return styles.savedHighlightBlue;
  if (color === "pink") return styles.savedHighlightPink;

  return styles.savedHighlightYellow;
}

function hasValidOffsets(annotation: AttemptAnnotation, text: string) {
  return (
    typeof annotation.startOffset === "number" &&
    typeof annotation.endOffset === "number" &&
    annotation.startOffset >= 0 &&
    annotation.endOffset > annotation.startOffset &&
    annotation.endOffset <= text.length
  );
}

function overlapsExistingRange(
  start: number,
  end: number,
  ranges: TextRange[],
) {
  return ranges.some((range) => start < range.end && end > range.start);
}

function findNonOverlappingTextIndex(
  text: string,
  selectedText: string,
  ranges: TextRange[],
) {
  const lowerText = text.toLowerCase();
  const lowerSelectedText = selectedText.toLowerCase();

  let searchFrom = 0;

  while (searchFrom < lowerText.length) {
    const start = lowerText.indexOf(lowerSelectedText, searchFrom);

    if (start === -1) return -1;

    const end = start + selectedText.length;

    if (!overlapsExistingRange(start, end, ranges)) {
      return start;
    }

    searchFrom = start + 1;
  }

  return -1;
}

function getRangesForParagraph(
  text: string,
  paragraphId: string,
  activeEvidence?: ActiveEvidence | null,
  savedAnnotations: AttemptAnnotation[] = [],
  showSavedAnnotations = true,
): TextRange[] {
  const ranges: TextRange[] = [];
  const lowerText = text.toLowerCase();

  if (showSavedAnnotations) {
    for (const annotation of savedAnnotations) {
      if (
        annotation.paragraphId &&
        annotation.paragraphId !== paragraphId
      ) {
        continue;
      }

      const selectedText = annotation.selectedText?.trim();

      if (!selectedText) continue;

      let start = -1;
      let end = -1;

      if (hasValidOffsets(annotation, text)) {
        start = annotation.startOffset as number;
        end = annotation.endOffset as number;
      } else {
        start = findNonOverlappingTextIndex(text, selectedText, ranges);
        end = start === -1 ? -1 : start + selectedText.length;
      }

      if (start === -1 || end === -1) continue;

      ranges.push({
        start,
        end,
        type: annotation.type === "NOTE" ? "note" : "highlight",
        color: annotation.color,
        noteText: annotation.noteText,
        text: text.slice(start, end),
        annotationId: annotation.id,
      });
    }
  }

  if (activeEvidence?.text.trim()) {
    const evidence = activeEvidence.text.trim();
    const start = lowerText.indexOf(evidence.toLowerCase());

    if (start !== -1) {
      ranges.push({
        start,
        end: start + evidence.length,
        type: "evidence",
        text: text.slice(start, start + evidence.length),
      });
    }
  }

  const sortedRanges = ranges.sort((a, b) => {
  if (a.start !== b.start) return a.start - b.start;

  if (a.type === "evidence") return -1;
  if (b.type === "evidence") return 1;

  return 0;
});

const acceptedRanges: TextRange[] = [];

for (const range of sortedRanges) {
  const overlapsAcceptedRange = acceptedRanges.some(
    (acceptedRange) =>
      range.start < acceptedRange.end && range.end > acceptedRange.start,
  );

  if (!overlapsAcceptedRange) {
    acceptedRanges.push(range);
  }
}

return acceptedRanges;
}

function renderParagraphText(
  text: string,
  paragraphId: string,
  activeEvidence?: ActiveEvidence | null,
  savedAnnotations: AttemptAnnotation[] = [],
  showSavedAnnotations = true,
  selectedAnnotationId?: string | null,
  onSelectAnnotation?: (payload: AnnotationSelectionPayload) => void,
) {
  const ranges = getRangesForParagraph(
    text,
    paragraphId,
    activeEvidence,
    savedAnnotations,
    showSavedAnnotations,
  );

  if (ranges.length === 0) return text;

  const parts: React.ReactNode[] = [];


  function handleSavedAnnotationClick(
  event: React.MouseEvent<HTMLElement>,
  annotationId?: string,
) {
  if (!annotationId) return;

  event.stopPropagation();

  const rect = event.currentTarget.getBoundingClientRect();

  onSelectAnnotation?.({
    annotationId,
    rect: {
      top: rect.top,
      left: rect.left,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    },
  });
}

  let cursor = 0;

  ranges.forEach((range, index) => {
    if (range.start > cursor) {
      parts.push(text.slice(cursor, range.start));
    }

if (range.type === "evidence") {
  parts.push(
    <mark
      key={`evidence-${index}`}
      id="active-evidence-hit"
      className={styles.activeEvidenceHighlight}
    >
      <span className={styles.activeEvidenceBadge}>
        Evidence for Q{activeEvidence?.questionNumber}
      </span>
      {range.text}
    </mark>,
  );
} else if (range.type === "note") {
      parts.push(
        <mark
  key={`note-${range.annotationId ?? index}`}
  className={`${styles.savedPassageAnnotation} ${styles.savedNoteHighlight} ${getAnnotationClass(
    range.color,
  )} ${
    range.annotationId === selectedAnnotationId
      ? styles.savedPassageAnnotationSelected
      : ""
  }`}
  onClick={(event) => handleSavedAnnotationClick(event, range.annotationId)}
          data-passage-annotation="true"
          data-annotation-id={range.annotationId}
          data-paragraph-id={paragraphId}
          data-start-offset={range.start}
          data-end-offset={range.end}
        >
          {range.text}
          <span
            className={styles.savedNoteBadge}
            data-annotation-ui="true"
          >
            Note
          </span>

          {range.noteText && (
            <span
              className={styles.savedNoteTooltip}
              data-annotation-ui="true"
            >
              {range.noteText}
            </span>
          )}
        </mark>,
      );
    } else {
      parts.push(
<mark
  key={`highlight-${range.annotationId ?? index}`}
  className={`${styles.savedPassageAnnotation} ${getAnnotationClass(
    range.color,
  )} ${
    range.annotationId === selectedAnnotationId
      ? styles.savedPassageAnnotationSelected
      : ""
  }`}
  onClick={(event) => handleSavedAnnotationClick(event, range.annotationId)}
          title="Saved highlight"
          data-passage-annotation="true"
          data-annotation-id={range.annotationId}
          data-paragraph-id={paragraphId}
          data-start-offset={range.start}
          data-end-offset={range.end}
        >
          {range.text}
        </mark>,
      );
    }

    cursor = range.end;
  });

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts;
}

export function PassagePanel({
  paragraphs,
  activeEvidence,
  readOnly = false,
  savedAnnotations = [],
  showSavedAnnotations = true,
  selectedAnnotationId = null,
  onSelectAnnotation,
  onClearSelectedAnnotation,
  paragraphGistHints,
  onRequestParagraphGist,
  onToggleParagraphGist,
}: PassagePanelProps) {
  useEffect(() => {
    if (!activeEvidence) return;

    const timeoutId = window.setTimeout(() => {
      const target = document.getElementById("active-evidence-hit");

      if (!target) return;

      target.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 80);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [activeEvidence]);

  return (
    <section className={styles.panel}>
      <div className={styles.panelHeader}>
        <h2 className={styles.panelTitle}>Reading Passage</h2>
        <p className={styles.panelHint}>
          {readOnly
            ? "Review your submitted attempt. Saved highlights, notes and evidence can be shown here."
            : "Select any word, phrase or sentence to highlight or take notes."}
        </p>
      </div>

      <div
  id="passage-scroll-area"
  className={styles.panelBody}
  onClick={(event) => {
    const target = event.target as HTMLElement;

    if (target.closest('[data-passage-annotation="true"]')) return;

    onClearSelectedAnnotation?.();
  }}
>
        {paragraphs.map((paragraph, index) => {
          const hasActiveEvidence = paragraphContainsEvidence(
            paragraph.text,
            activeEvidence,
          );

          const gistHint = paragraphGistHints?.find(
            (hint) => hint.paragraphId === paragraph.id,
          );

          return (
            <article
              key={paragraph.id}
              data-passage-paragraph="true"
              data-paragraph-id={paragraph.id}
              className={`${styles.paragraph} ${
                hasActiveEvidence ? styles.activeEvidenceParagraph : ""
              }`}
            >
              <p className={styles.paragraphLabel}>
                Paragraph {index + 1} · {paragraph.titleEn}{" "}
                <span>({paragraph.titleVi})</span>
                {gistHint ? (
                  gistHint.isRevealed ? (
                    <button
                      type="button"
                      className={styles.paragraphGistToggle}
                      onClick={() => onToggleParagraphGist?.(paragraph.id)}
                      aria-expanded={gistHint.isExpanded}
                    >
                      {gistHint.isExpanded ? "▲ Gist" : "▼ Gist"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.paragraphGistTrigger}
                      onClick={() => onRequestParagraphGist?.(paragraph.id)}
                      disabled={!gistHint.canAfford}
                      title={
                        gistHint.canAfford
                          ? `Reveal this paragraph's gist (costs ${gistHint.cost} hint point${
                              gistHint.cost === 1 ? "" : "s"
                            })`
                          : "Not enough hint points"
                      }
                    >
                      💡 Gist · {gistHint.cost}pt
                    </button>
                  )
                ) : null}
              </p>

              {gistHint?.isRevealed && gistHint.isExpanded ? (
                <div className={styles.paragraphGistStrip}>
                  <p>{gistHint.gistVi}</p>
                  <p className={styles.paragraphGistStripEn}>
                    {gistHint.gistEn}
                  </p>
                </div>
              ) : null}

              <p
                className={styles.paragraphText}
                data-passage-text="true"
              >
              {renderParagraphText(
                paragraph.text,
                paragraph.id,
                activeEvidence,
                savedAnnotations,
                showSavedAnnotations,
                selectedAnnotationId,
                onSelectAnnotation,
              )}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}