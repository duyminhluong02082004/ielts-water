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
// always free once revealed). Marker visibility is gated by Assist Mode
// (see PassagePanelProps.isAssistModeActive) independently of both.
export type ParagraphGistHint = {
  id: string;
  paragraphId: string;
  gistEn: string;
  gistVi: string;
  cost: number;
  isRevealed: boolean;
  isExpanded: boolean;
  canAfford: boolean;
};

// Practice Assist Credits (Practice pre-submit only). `text` is the exact
// sentence string PassagePanel searches for within the paragraph — matching
// happens inside this component (not the caller) so it can reuse the same
// safe, ambiguity-aware indexOf logic already used for saved annotations
// and evidence. Same persisted-vs-local split as ParagraphGistHint.
export type SentenceHelpHint = {
  id: string;
  paragraphId: string;
  text: string;
  contentEn: string;
  contentVi: string;
  cost: number;
  isRevealed: boolean;
  isExpanded: boolean;
  canAfford: boolean;
  // The sentence's real 1-indexed position within its paragraph, looked
  // up by the caller from getSentenceHelpReadiness's sentenceOrdinalsById
  // (computed from the complete, unfiltered lesson — never from this
  // component's own render-time hint list). Optional so a missing/invalid
  // match (should never happen once readiness passes) fails safe instead
  // of asserting a wrong number — see getSentenceLabel below.
  sentenceOrdinal?: number;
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
  // Practice Assist Credits: Assist Mode is a pure visibility toggle, never
  // charged. When false, the passage is completely clean — no markers, no
  // icons — regardless of what's already unlocked. Persisted entitlement
  // (isRevealed) and local expand state (isExpanded) are untouched either
  // way; only rendering is gated. See ReadingExamPage for the state owner.
  isAssistModeActive?: boolean;
  // Namespaced hint id (paragraph-gist:... / sentence-help:...) of the one
  // hint currently showing an unlock confirm prompt, or null. Shared across
  // both hint types since only one prompt can be open at a time.
  pendingHintId?: string | null;
  paragraphGistHints?: ParagraphGistHint[];
  onSelectParagraphGist?: (paragraphId: string) => void;
  onConfirmParagraphGist?: (paragraphId: string) => void;
  sentenceHelpHints?: SentenceHelpHint[];
  onSelectSentenceHelp?: (hintId: string) => void;
  onConfirmSentenceHelp?: (hintId: string) => void;
  onCancelPendingHint?: () => void;
};

type TextRange = {
  start: number;
  end: number;
  type: "evidence" | "highlight" | "note" | "sentence-hint";
  color?: AttemptAnnotation["color"];
  noteText?: string;
  text: string;
  annotationId?: string;
  sentenceHintId?: string;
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

// Evidence always wins on a tied start offset; the learner's own saved
// highlights/notes come next; a sentence-hint point is lowest priority —
// if it lands strictly inside one of the above, the inline marker simply
// doesn't render for it (see getRangesForParagraph's second return value,
// which lets the caller offer a fallback control instead of losing access
// to the hint).
function getRangeTypePriority(type: TextRange["type"]) {
  if (type === "evidence") return 0;
  if (type === "sentence-hint") return 2;

  return 1;
}

function getRangesForParagraph(
  text: string,
  paragraphId: string,
  activeEvidence?: ActiveEvidence | null,
  savedAnnotations: AttemptAnnotation[] = [],
  showSavedAnnotations = true,
  sentenceHelpHints: SentenceHelpHint[] = [],
): { acceptedRanges: TextRange[]; suppressedSentenceHintIds: string[] } {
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

  // Sentence Help: exact, case-insensitive, single-occurrence match only.
  // No match, or more than one possible match, means this hint is never a
  // candidate at all — not suppressed, simply not safe to offer anywhere.
  // The marker itself is a zero-length point placed right after the
  // matched sentence (start === end) — a boundary marker, not a span — so
  // it never wraps or visually decorates the sentence text.
  const sentenceHintCandidateIds: string[] = [];

  for (const hint of sentenceHelpHints) {
    if (hint.paragraphId !== paragraphId) continue;

    const target = hint.text.trim();

    if (!target) continue;

    const lowerTarget = target.toLowerCase();
    const start = lowerText.indexOf(lowerTarget);

    if (start === -1) continue;

    const secondOccurrence = lowerText.indexOf(lowerTarget, start + 1);

    if (secondOccurrence !== -1) continue;

    sentenceHintCandidateIds.push(hint.id);

    const point = start + target.length;

    ranges.push({
      start: point,
      end: point,
      type: "sentence-hint",
      text: "",
      sentenceHintId: hint.id,
    });
  }

  const sortedRanges = ranges.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;

    return getRangeTypePriority(a.type) - getRangeTypePriority(b.type);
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

  const acceptedSentenceHintIds = new Set(
    acceptedRanges
      .filter((range) => range.type === "sentence-hint")
      .map((range) => range.sentenceHintId as string),
  );

  const suppressedSentenceHintIds = sentenceHintCandidateIds.filter(
    (hintId) => !acceptedSentenceHintIds.has(hintId),
  );

  return { acceptedRanges, suppressedSentenceHintIds };
}

function isSentenceHintRegionVisible(
  hint: SentenceHelpHint,
  isAssistModeActive: boolean,
  pendingHintId: string | null | undefined,
) {
  return (
    isAssistModeActive &&
    (hint.id === pendingHintId || (hint.isRevealed && hint.isExpanded))
  );
}

function renderParagraphText(
  text: string,
  paragraphId: string,
  activeEvidence?: ActiveEvidence | null,
  savedAnnotations: AttemptAnnotation[] = [],
  showSavedAnnotations = true,
  selectedAnnotationId?: string | null,
  onSelectAnnotation?: (payload: AnnotationSelectionPayload) => void,
  sentenceHelpHints: SentenceHelpHint[] = [],
  isAssistModeActive = false,
  pendingHintId: string | null = null,
  onSelectSentenceHelp?: (hintId: string) => void,
): { nodes: React.ReactNode[] | string; suppressedSentenceHintIds: string[] } {
  const { acceptedRanges: ranges, suppressedSentenceHintIds } =
    getRangesForParagraph(
      text,
      paragraphId,
      activeEvidence,
      savedAnnotations,
      showSavedAnnotations,
      sentenceHelpHints,
    );

  if (ranges.length === 0) {
    return { nodes: text, suppressedSentenceHintIds };
  }

  const sentenceHelpHintById = new Map(
    sentenceHelpHints.map((hint) => [hint.id, hint]),
  );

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
    } else if (range.type === "sentence-hint") {
      const hint = sentenceHelpHintById.get(range.sentenceHintId as string);

      // A point marker only ever renders while Assist Mode is on — off,
      // the passage must be completely clean. The strip region below the
      // paragraph stays mounted regardless (see the component body), so
      // no content or entitlement is lost by not rendering the marker.
      if (hint && isAssistModeActive) {
        const isLocked = !hint.isRevealed;
        const isRegionVisible = isSentenceHintRegionVisible(
          hint,
          isAssistModeActive,
          pendingHintId,
        );

        // Intentionally NOT disabled when !hint.canAfford: a locked marker
        // stays clickable at 0 credits so the learner can still open the
        // prompt and see what the hint is, what it costs, and why it can't
        // be purchased right now. The actual purchase gate is the Unlock
        // button inside the confirm prompt below, which IS natively
        // disabled when unaffordable (see onConfirmSentenceHelp's prompt).
        parts.push(
          <button
            key={`sentence-hint-${hint.id}`}
            type="button"
            className={styles.sentenceHintMarker}
            onClick={() => onSelectSentenceHelp?.(hint.id)}
            aria-expanded={isRegionVisible}
            aria-controls={`sentence-help-strip-${hint.id}`}
            data-annotation-ui="true"
            title={
              isLocked
                ? hint.canAfford
                  ? `Unlock Sentence Help (costs ${hint.cost} credit${hint.cost === 1 ? "" : "s"})`
                  : "Not enough Assist Credits"
                : hint.isExpanded
                  ? "Collapse Sentence Help"
                  : "Expand Sentence Help"
            }
          >
            {isLocked ? `💬 ${hint.cost}` : "💬"}
          </button>,
        );
      }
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

  return { nodes: parts, suppressedSentenceHintIds };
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
  isAssistModeActive = false,
  pendingHintId = null,
  paragraphGistHints,
  onSelectParagraphGist,
  onConfirmParagraphGist,
  sentenceHelpHints,
  onSelectSentenceHelp,
  onConfirmSentenceHelp,
  onCancelPendingHint,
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

          const isGistRegionVisible =
            Boolean(gistHint) &&
            isAssistModeActive &&
            (gistHint?.id === pendingHintId ||
              (gistHint?.isRevealed && gistHint?.isExpanded));

          const sentenceHintsForParagraph = (sentenceHelpHints ?? []).filter(
            (hint) => hint.paragraphId === paragraph.id,
          );

          const { nodes: paragraphTextNodes, suppressedSentenceHintIds } =
            renderParagraphText(
              paragraph.text,
              paragraph.id,
              activeEvidence,
              savedAnnotations,
              showSavedAnnotations,
              selectedAnnotationId,
              onSelectAnnotation,
              sentenceHintsForParagraph,
              isAssistModeActive,
              pendingHintId,
              onSelectSentenceHelp,
            );

          const fallbackSentenceHints = sentenceHintsForParagraph.filter(
            (hint) => suppressedSentenceHintIds.includes(hint.id),
          );

          // Fail safe: sentenceOrdinal is computed upstream, once, from the
          // complete ready paragraph — before any risk-filtering or
          // expand/unlock state can affect it (see SentenceHelpHint's doc
          // comment). If it's ever missing, render a plain "Sentence"
          // label rather than asserting a specific, possibly-wrong number.
          function getSentenceLabel(hint: SentenceHelpHint) {
            return typeof hint.sentenceOrdinal === "number"
              ? `Sentence ${hint.sentenceOrdinal}`
              : "Sentence";
          }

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
                {isAssistModeActive && gistHint ? (
                  // Same intentional not-disabled-by-afford pattern as the
                  // Sentence Help marker above — the Unlock button in the
                  // confirm prompt below is the real purchase gate.
                  <button
                    type="button"
                    className={
                      gistHint.isRevealed
                        ? styles.paragraphGistToggle
                        : styles.paragraphGistTrigger
                    }
                    onClick={() => onSelectParagraphGist?.(paragraph.id)}
                    aria-expanded={isGistRegionVisible}
                    aria-controls={`paragraph-gist-strip-${paragraph.id}`}
                    data-annotation-ui="true"
                    title={
                      gistHint.isRevealed
                        ? gistHint.isExpanded
                          ? "Collapse this paragraph's gist"
                          : "Expand this paragraph's gist"
                        : gistHint.canAfford
                          ? `Unlock this paragraph's gist (costs ${gistHint.cost} credit${
                              gistHint.cost === 1 ? "" : "s"
                            })`
                          : "Not enough Assist Credits"
                    }
                  >
                    {gistHint.isRevealed
                      ? gistHint.isExpanded
                        ? "▲ Gist"
                        : "▼ Gist"
                      : `💡 Gist · ${gistHint.cost}`}
                  </button>
                ) : null}
              </p>

              {gistHint ? (
                <div
                  id={`paragraph-gist-strip-${paragraph.id}`}
                  hidden={!isGistRegionVisible}
                  className={styles.paragraphGistStrip}
                >
                  {pendingHintId === gistHint.id ? (
                    <div className={styles.hintConfirmPrompt}>
                      <p className={styles.hintConfirmPromptText}>
                        Unlock Paragraph Gist · {gistHint.cost} credit
                        {gistHint.cost === 1 ? "" : "s"}
                      </p>
                      <div className={styles.hintConfirmActions}>
                        {/* Real zero-credit gate — see the Sentence Help
                            confirm prompt for the full explanation. */}
                        <button
                          type="button"
                          className={styles.hintConfirmButton}
                          onClick={() =>
                            onConfirmParagraphGist?.(paragraph.id)
                          }
                          disabled={!gistHint.canAfford}
                          data-annotation-ui="true"
                        >
                          Unlock
                        </button>
                        <button
                          type="button"
                          className={styles.hintCancelButton}
                          onClick={() => onCancelPendingHint?.()}
                          data-annotation-ui="true"
                        >
                          Cancel
                        </button>
                      </div>
                      {!gistHint.canAfford ? (
                        <p className={styles.hintConfirmInsufficient}>
                          Not enough Assist Credits.
                        </p>
                      ) : null}
                    </div>
                  ) : gistHint.isRevealed && gistHint.isExpanded ? (
                    <>
                      <p>{gistHint.gistVi}</p>
                      <p className={styles.paragraphGistStripEn}>
                        {gistHint.gistEn}
                      </p>
                    </>
                  ) : null}
                </div>
              ) : null}

              <p
                className={styles.paragraphText}
                data-passage-text="true"
              >
              {paragraphTextNodes}
              </p>

              {isAssistModeActive && fallbackSentenceHints.length > 0 ? (
                <div className={styles.sentenceHintFallbackRow}>
                  {fallbackSentenceHints.map((hint) => {
                    const isLocked = !hint.isRevealed;
                    const isRegionVisible = isSentenceHintRegionVisible(
                      hint,
                      isAssistModeActive,
                      pendingHintId,
                    );

                    return (
                      <button
                        key={hint.id}
                        type="button"
                        className={styles.sentenceHintFallbackButton}
                        onClick={() => onSelectSentenceHelp?.(hint.id)}
                        aria-expanded={isRegionVisible}
                        aria-controls={`sentence-help-strip-${hint.id}`}
                        data-annotation-ui="true"
                        title={
                          isLocked
                            ? hint.canAfford
                              ? `Unlock Sentence Help (costs ${hint.cost} credit${
                                  hint.cost === 1 ? "" : "s"
                                })`
                              : "Not enough Assist Credits"
                            : hint.isExpanded
                              ? "Collapse Sentence Help"
                              : "Expand Sentence Help"
                        }
                      >
                        {getSentenceLabel(hint)}:{" "}
                        {isLocked ? `💬 ${hint.cost}` : "💬"}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {sentenceHintsForParagraph.length > 0 ? (
                <div className={styles.sentenceHintStripList}>
                  {sentenceHintsForParagraph.map((hint) => {
                    const isRegionVisible = isSentenceHintRegionVisible(
                      hint,
                      isAssistModeActive,
                      pendingHintId,
                    );

                    return (
                      <div
                        key={hint.id}
                        id={`sentence-help-strip-${hint.id}`}
                        hidden={!isRegionVisible}
                        className={styles.sentenceHintStrip}
                      >
                        {pendingHintId === hint.id ? (
                          <div className={styles.hintConfirmPrompt}>
                            <p className={styles.hintConfirmPromptText}>
                              Unlock Sentence Help · {hint.cost} credit
                              {hint.cost === 1 ? "" : "s"}
                            </p>
                            <div className={styles.hintConfirmActions}>
                              {/* The natively-disabled Unlock button is the
                                  real zero-credit gate — opening this prompt
                                  never spends anything on its own. */}
                              <button
                                type="button"
                                className={styles.hintConfirmButton}
                                onClick={() =>
                                  onConfirmSentenceHelp?.(hint.id)
                                }
                                disabled={!hint.canAfford}
                                data-annotation-ui="true"
                              >
                                Unlock
                              </button>
                              <button
                                type="button"
                                className={styles.hintCancelButton}
                                onClick={() => onCancelPendingHint?.()}
                                data-annotation-ui="true"
                              >
                                Cancel
                              </button>
                            </div>
                            {!hint.canAfford ? (
                              <p className={styles.hintConfirmInsufficient}>
                                Not enough Assist Credits.
                              </p>
                            ) : null}
                          </div>
                        ) : hint.isRevealed && hint.isExpanded ? (
                          <>
                            <p className={styles.sentenceHintStripLabel}>
                              {getSentenceLabel(hint)}
                            </p>
                            <p>{hint.contentVi}</p>
                            <p className={styles.sentenceHintStripEn}>
                              {hint.contentEn}
                            </p>
                          </>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
