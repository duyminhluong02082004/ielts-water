import { useEffect } from "react";
import type React from "react";
import type { AttemptAnnotation } from "../../types/learning.types";
import type { TeacherLexiconHint } from "../../lib/reading-exam/practiceAssistEconomy";
import { formatParagraphLabel } from "../../lib/reading/paragraphLabel";
import styles from "../../styles/readingExam.module.css";

type Paragraph = {
  id: string;
  label: string;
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
  // highlights, no rows — regardless of what's already unlocked. Persisted
  // entitlement (isRevealed) and local expand state (isExpanded) are
  // untouched either way; only rendering is gated. See ReadingExamPage for
  // the state owner.
  isAssistModeActive?: boolean;
  // Namespaced hint id (paragraph-gist:... / sentence-help:... /
  // teacher-lexicon:...) of the one hint currently showing an unlock
  // confirm prompt, or null. Shared across all three hint types since only
  // one prompt can be open at a time.
  pendingHintId?: string | null;
  paragraphGistHints?: ParagraphGistHint[];
  onSelectParagraphGist?: (paragraphId: string) => void;
  onConfirmParagraphGist?: (paragraphId: string) => void;
  sentenceHelpHints?: SentenceHelpHint[];
  onSelectSentenceHelp?: (hintId: string) => void;
  onConfirmSentenceHelp?: (hintId: string) => void;
  // Practice Assist Credits (Teacher Lexicon). Each hint's `spans` are
  // pre-resolved by getTeacherLexiconStaticCandidates/
  // deriveTeacherLexiconRenderSpans — PassagePanel highlights those exact
  // [start, end) ranges without re-searching paragraph text. A canonical
  // term whose words are non-contiguous within its location anchor (e.g.
  // "reconnect with nature" inside "reconnect residents with nature")
  // resolves to more than one span, all belonging to the same hint. No
  // answer/evidence filtering applies to these hints — see the Phase 4
  // semantic reset.
  teacherLexiconHints?: TeacherLexiconHint[];
  onSelectTeacherLexiconHint?: (hintId: string) => void;
  onConfirmTeacherLexiconHint?: (hintId: string) => void;
  onCancelPendingHint?: () => void;
};

// --- Batch 4.2: mode-based Teacher Lexicon priority -------------------------
//
// Annotation decorations (evidence / learner highlight / learner note) and
// Teacher Lexicon decorations are computed and accept/reject-resolved as two
// SEPARATE pools, not one mutually-exclusive pool — a learner highlight/note
// overlapping a Teacher Lexicon span never suppresses it into the fallback
// row. Teacher Lexicon only still competes against OTHER Teacher Lexicon
// spans (a genuine authoring collision, e.g. two entries whose anchors
// overlap) — that's the one case the fallback row still exists for.
//
// How the overlap actually renders is a MODE-BASED PRIORITY, not a visual
// composition: while Assist Mode is on, Teacher Lexicon owns the entire
// text-background channel on any segment it covers, full stop — no mixed
// yellow-background-plus-purple-ring state a learner would have to
// interpret. The learner's stored highlight/note is never touched; it is
// simply not what gets drawn while Assist Mode is on over that span. Turn
// Assist Mode off and the original highlight/note reappears exactly as
// authored (see renderComposedWindow/renderLexiconOnlyMark). This
// deliberately replaces an earlier composable-overlay design (background +
// accent ring layered together) that shipped briefly and was judged too
// visually ambiguous to scan quickly.

type AnnotationDecoration = {
  kind: "evidence" | "highlight" | "note";
  start: number;
  end: number;
  color?: AttemptAnnotation["color"];
  noteText?: string;
  annotationId?: string;
};

type LexiconDecoration = {
  start: number;
  end: number;
  hint: TeacherLexiconHint;
};

type SentenceRow = {
  start: number;
  end: number;
  hint?: SentenceHelpHint;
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

function overlapsExistingAnnotation(
  start: number,
  end: number,
  decorations: AnnotationDecoration[],
) {
  return decorations.some((d) => start < d.end && end > d.start);
}

function findNonOverlappingTextIndex(
  text: string,
  selectedText: string,
  decorations: AnnotationDecoration[],
) {
  const lowerText = text.toLowerCase();
  const lowerSelectedText = selectedText.toLowerCase();

  let searchFrom = 0;

  while (searchFrom < lowerText.length) {
    const start = lowerText.indexOf(lowerSelectedText, searchFrom);

    if (start === -1) return -1;

    const end = start + selectedText.length;

    if (!overlapsExistingAnnotation(start, end, decorations)) {
      return start;
    }

    searchFrom = start + 1;
  }

  return -1;
}

function getAnnotationTypePriority(kind: AnnotationDecoration["kind"]) {
  return kind === "evidence" ? 0 : 1;
}

// Evidence / learner highlight / learner note only — Teacher Lexicon is
// computed entirely separately (computeLexiconDecorations) and is never
// part of this accept/reject pass, so it can never suppress or be
// suppressed by a learner's own annotation. Priority among these three
// (evidence wins) is unchanged from before Batch 4.1.
function computeAnnotationDecorations(
  text: string,
  paragraphId: string,
  activeEvidence: ActiveEvidence | null | undefined,
  savedAnnotations: AttemptAnnotation[],
  showSavedAnnotations: boolean,
): AnnotationDecoration[] {
  const decorations: AnnotationDecoration[] = [];
  const lowerText = text.toLowerCase();

  if (showSavedAnnotations) {
    for (const annotation of savedAnnotations) {
      if (annotation.paragraphId && annotation.paragraphId !== paragraphId) {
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
        start = findNonOverlappingTextIndex(text, selectedText, decorations);
        end = start === -1 ? -1 : start + selectedText.length;
      }

      if (start === -1 || end === -1) continue;

      decorations.push({
        kind: annotation.type === "NOTE" ? "note" : "highlight",
        start,
        end,
        color: annotation.color,
        noteText: annotation.noteText,
        annotationId: annotation.id,
      });
    }
  }

  if (activeEvidence?.text.trim()) {
    const evidence = activeEvidence.text.trim();
    const start = lowerText.indexOf(evidence.toLowerCase());

    if (start !== -1) {
      decorations.push({ kind: "evidence", start, end: start + evidence.length });
    }
  }

  const sorted = decorations.sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;

    return getAnnotationTypePriority(a.kind) - getAnnotationTypePriority(b.kind);
  });

  const accepted: AnnotationDecoration[] = [];

  for (const decoration of sorted) {
    const overlaps = accepted.some(
      (a) => decoration.start < a.end && decoration.end > a.start,
    );

    if (!overlaps) accepted.push(decoration);
  }

  return accepted;
}

// Teacher Lexicon: each hint's `spans` are already resolved upstream by
// getTeacherLexiconStaticCandidates/deriveTeacherLexiconRenderSpans — the
// canonical term's own tokens located within a verified-unique anchor match
// against the FULL paragraph text. This never re-searches text. A hint with
// multiple spans (a canonical term whose words are non-contiguous within
// its location anchor, e.g. "reconnect with nature" inside "reconnect
// residents with nature") expands to one candidate decoration per span,
// all pointing at the same hint — renderComposedWindow already treats each
// span as an independent segment, so this produces two separately
// highlighted, separately clickable words that both open the one hint.
//
// Accept/reject only runs Teacher-Lexicon-vs-Teacher-Lexicon, at whole-hint
// granularity (if any one span of a hint collides with an already-accepted
// span from a DIFFERENT hint, every span of the colliding hint is dropped
// together — never a half-highlighted term) — a learner annotation is
// never part of this pool, so it can never cause a Teacher Lexicon entry to
// be suppressed. No answer/evidence filtering — eligibility here is
// location/data integrity only (Phase 4 semantic reset).
function computeLexiconDecorations(
  text: string,
  paragraphId: string,
  teacherLexiconHints: TeacherLexiconHint[],
): { accepted: LexiconDecoration[]; suppressedHintIds: string[] } {
  const hintsForParagraph = teacherLexiconHints.filter(
    (hint) => hint.paragraphId === paragraphId,
  );

  const candidates: LexiconDecoration[] = [];

  for (const hint of hintsForParagraph) {
    for (const span of hint.spans) {
      if (span.start < 0 || span.end > text.length || span.end <= span.start) {
        continue;
      }

      candidates.push({ start: span.start, end: span.end, hint });
    }
  }

  const sorted = [...candidates].sort((a, b) => a.start - b.start);
  const accepted: LexiconDecoration[] = [];
  const rejectedHintIds = new Set<string>();

  for (const candidate of sorted) {
    if (rejectedHintIds.has(candidate.hint.id)) continue;

    const overlaps = accepted.some(
      (a) =>
        a.hint.id !== candidate.hint.id &&
        candidate.start < a.end &&
        candidate.end > a.start,
    );

    if (overlaps) {
      rejectedHintIds.add(candidate.hint.id);

      for (let index = accepted.length - 1; index >= 0; index -= 1) {
        if (accepted[index].hint.id === candidate.hint.id) accepted.splice(index, 1);
      }

      continue;
    }

    accepted.push(candidate);
  }

  const acceptedHintIds = new Set(accepted.map((d) => d.hint.id));
  const suppressedHintIds = hintsForParagraph
    .filter((hint) => !acceptedHintIds.has(hint.id))
    .map((hint) => hint.id);

  return { accepted, suppressedHintIds };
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

function isTeacherLexiconRegionVisible(
  hint: TeacherLexiconHint,
  isAssistModeActive: boolean,
  pendingHintId: string | null | undefined,
) {
  return (
    isAssistModeActive &&
    (hint.id === pendingHintId || (hint.isRevealed && hint.isExpanded))
  );
}

// Reliable, non-regex sentence segmentation for Guided Reading. Reuses each
// Sentence Help hint's own authored `text` — already required to match the
// paragraph exactly once, the same safety check Sentence Help has always
// used — to locate that sentence's [start, end) range. If EVERY hint for
// this paragraph resolves safely and their ranges don't overlap, the
// paragraph can be split one row per sentence; if anything fails (should
// not happen once sentenceHelpReadiness has passed lesson-wide), row
// splitting is abandoned for this paragraph and it falls back to one
// continuous block — never a partially-split, ambiguous layout. A genuine
// gap between two matched sentences (non-whitespace — e.g. a sentence
// whose own hint didn't resolve) still gets its own untriggered row so it
// doesn't silently fuse onto a neighbour's row; pure whitespace gaps are
// absorbed as the next row's leading text.
function computeSentenceRows(
  text: string,
  paragraphId: string,
  sentenceHelpHints: SentenceHelpHint[],
): SentenceRow[] | null {
  const hintsForParagraph = sentenceHelpHints.filter(
    (hint) => hint.paragraphId === paragraphId,
  );

  if (hintsForParagraph.length === 0) return null;

  const lowerText = text.toLowerCase();
  const matched: { start: number; end: number; hint: SentenceHelpHint }[] = [];

  for (const hint of hintsForParagraph) {
    const target = hint.text.trim();

    if (!target) return null;

    const lowerTarget = target.toLowerCase();
    const start = lowerText.indexOf(lowerTarget);

    if (start === -1) return null;

    const secondOccurrence = lowerText.indexOf(lowerTarget, start + 1);

    if (secondOccurrence !== -1) return null;

    matched.push({ start, end: start + target.length, hint });
  }

  matched.sort((a, b) => a.start - b.start);

  for (let index = 1; index < matched.length; index += 1) {
    if (matched[index].start < matched[index - 1].end) return null;
  }

  const rows: SentenceRow[] = [];
  let cursor = 0;

  for (const match of matched) {
    if (match.start > cursor) {
      const gap = text.slice(cursor, match.start);

      if (gap.trim().length > 0) {
        rows.push({ start: cursor, end: match.start });
        cursor = match.start;
      }
    }

    rows.push({ start: cursor, end: match.end, hint: match.hint });
    cursor = match.end;
  }

  if (cursor < text.length) {
    rows.push({ start: cursor, end: text.length });
  }

  return rows;
}

type RenderRangeContext = {
  paragraphId: string;
  activeEvidence?: ActiveEvidence | null;
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: AnnotationSelectionPayload) => void;
  isAssistModeActive: boolean;
  pendingHintId: string | null;
  onSelectTeacherLexiconHint?: (hintId: string) => void;
};

function handleSavedAnnotationClick(
  event: React.MouseEvent<HTMLElement>,
  annotationId: string | undefined,
  onSelectAnnotation: RenderRangeContext["onSelectAnnotation"],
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

// A genuine click has a collapsed (empty) browser selection; a drag that
// created or crossed a text selection does not. This is the same signal
// SelectionToolbar's own mouseup handler already uses to decide whether a
// gesture was a selection — reused here, not reinvented, so a learner
// dragging through or across a highlighted vocabulary span (including one
// that overlaps their own highlight) to select passage text is never
// misread as a click on it.
function isGenuineClick() {
  const selection = window.getSelection();

  return !selection || selection.isCollapsed || selection.toString().length === 0;
}

function getLexiconTitle(hint: TeacherLexiconHint) {
  if (!hint.isRevealed) {
    return hint.canAfford
      ? `Unlock vocabulary hint (costs ${hint.cost} credit${hint.cost === 1 ? "" : "s"})`
      : "Not enough Assist Credits";
  }

  return hint.isExpanded ? "Collapse vocabulary hint" : "Expand vocabulary hint";
}

// Teacher Lexicon segment. `noteOverlay`, when present, means this span also
// covers a learner NOTE that Assist Mode is currently visually superseding
// (see the mode-based priority rule at renderComposedWindow) — the note's
// own background/border is intentionally NOT rendered here (Teacher Lexicon
// owns the single text-background channel while Assist Mode is on, no mixed
// states), but its badge/tooltip are still rendered so the note stays
// discoverable and its stored content is never hidden, only visually
// deprioritized. A learner highlight that ISN'T a note contributes nothing
// extra here — this renders identically to a plain, non-overlapping Teacher
// Lexicon term for that case, by design.
function renderLexiconOnlyMark(
  hint: TeacherLexiconHint,
  segText: string,
  key: string,
  context: RenderRangeContext,
  noteOverlay?: { annotation: AnnotationDecoration; renderedNoteBadgeIds: Set<string> },
): React.ReactNode {
  const isLocked = !hint.isRevealed;
  const isRegionVisible = isTeacherLexiconRegionVisible(
    hint,
    context.isAssistModeActive,
    context.pendingHintId,
  );

  const isNote = noteOverlay?.annotation.kind === "note";
  const badgeKey = noteOverlay
    ? noteOverlay.annotation.annotationId ?? `note-${key}`
    : "";
  const showBadge = Boolean(
    isNote && noteOverlay && !noteOverlay.renderedNoteBadgeIds.has(badgeKey),
  );

  if (showBadge && noteOverlay) noteOverlay.renderedNoteBadgeIds.add(badgeKey);

  return (
    <mark
      key={`lexicon-${key}`}
      className={`${styles.teacherLexiconTerm} ${
        isLocked ? styles.teacherLexiconTermLocked : styles.teacherLexiconTermUnlocked
      }`}
      role="button"
      tabIndex={0}
      aria-expanded={isRegionVisible}
      aria-controls={`teacher-lexicon-strip-${hint.id}`}
      // Deliberately NOT data-annotation-ui — this span carries real,
      // meaningful passage text, so it must stay part of the plain-text
      // walk SelectionToolbar uses to compute selection offsets.
      title={
        isNote
          ? `Saved note underneath · ${getLexiconTitle(hint)}`
          : getLexiconTitle(hint)
      }
      onClick={(event) => {
        if (!isGenuineClick()) return;

        event.stopPropagation();
        context.onSelectTeacherLexiconHint?.(hint.id);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          context.onSelectTeacherLexiconHint?.(hint.id);
        }
      }}
    >
      {segText}
      {showBadge ? (
        <span className={styles.savedNoteBadge} data-annotation-ui="true">
          Note
        </span>
      ) : null}

      {showBadge && noteOverlay?.annotation.noteText ? (
        <span className={styles.savedNoteTooltip} data-annotation-ui="true">
          {noteOverlay.annotation.noteText}
        </span>
      ) : null}
    </mark>
  );
}

// Learner annotation segment (highlight or note) — plain rendering, exactly
// as authored, with no Teacher Lexicon involvement. Only reached when this
// segment has no Teacher Lexicon span, or Assist Mode is off (see the
// isAssistModeActive gate around lexiconMatch in renderComposedWindow) —
// mode-based priority, not composition: a segment that also has an active
// Teacher Lexicon span while Assist Mode is on renders via
// renderLexiconOnlyMark instead, never both at once.
function renderAnnotationMark(
  annotation: AnnotationDecoration,
  segStart: number,
  segEnd: number,
  segText: string,
  key: string,
  context: RenderRangeContext,
  renderedNoteBadgeIds: Set<string>,
): React.ReactNode {
  const isNote = annotation.kind === "note";
  const badgeKey = annotation.annotationId ?? `note-${key}`;
  const showBadge = isNote && !renderedNoteBadgeIds.has(badgeKey);

  if (showBadge) renderedNoteBadgeIds.add(badgeKey);

  const className = [
    styles.savedPassageAnnotation,
    isNote ? styles.savedNoteHighlight : "",
    getAnnotationClass(annotation.color),
    annotation.annotationId === context.selectedAnnotationId
      ? styles.savedPassageAnnotationSelected
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <mark
      key={`annotation-${key}`}
      className={className}
      onClick={(event) =>
        handleSavedAnnotationClick(event, annotation.annotationId, context.onSelectAnnotation)
      }
      title={isNote ? undefined : "Saved highlight"}
      data-passage-annotation="true"
      data-annotation-id={annotation.annotationId}
      data-paragraph-id={context.paragraphId}
      data-start-offset={segStart}
      data-end-offset={segEnd}
    >
      {segText}
      {isNote && showBadge ? (
        <span className={styles.savedNoteBadge} data-annotation-ui="true">
          Note
        </span>
      ) : null}

      {isNote && showBadge && annotation.noteText ? (
        <span className={styles.savedNoteTooltip} data-annotation-ui="true">
          {annotation.noteText}
        </span>
      ) : null}
    </mark>
  );
}

function computeBreakpoints(
  windowStart: number,
  windowEnd: number,
  annotationDecorations: AnnotationDecoration[],
  lexiconDecorations: LexiconDecoration[],
): number[] {
  const points = new Set<number>([windowStart, windowEnd]);

  for (const d of annotationDecorations) {
    if (d.end <= windowStart || d.start >= windowEnd) continue;

    points.add(Math.max(d.start, windowStart));
    points.add(Math.min(d.end, windowEnd));
  }

  for (const d of lexiconDecorations) {
    if (d.end <= windowStart || d.start >= windowEnd) continue;

    points.add(Math.max(d.start, windowStart));
    points.add(Math.min(d.end, windowEnd));
  }

  return Array.from(points).sort((a, b) => a - b);
}

// Renders [windowStart, windowEnd) of `text` by partitioning it at every
// annotation/lexicon boundary (a standard interval-flattening pass) and
// rendering each resulting segment according to a MODE-BASED PRIORITY, not
// composition (Batch 4.2 UX correction — an earlier composable/mixed-visual
// approach was explicitly reverted): evidence always wins outright; then,
// while Assist Mode is on, any segment with an active Teacher Lexicon span
// renders as pure Teacher Lexicon regardless of whether a learner
// annotation also covers it (the annotation's stored data is untouched,
// just not the thing drawn); otherwise the segment renders as a plain
// learner annotation or plain text. Because lexiconMatch is only ever
// looked up while isAssistModeActive is true, turning Assist Mode off makes
// every segment fall through to the annotation branch again — the
// learner's original highlight/note reappears exactly as authored, with no
// separate restore step.
function renderComposedWindow(
  text: string,
  windowStart: number,
  windowEnd: number,
  annotationDecorations: AnnotationDecoration[],
  lexiconDecorations: LexiconDecoration[],
  context: RenderRangeContext,
  renderedNoteBadgeIds: Set<string>,
): React.ReactNode[] {
  const breakpoints = computeBreakpoints(
    windowStart,
    windowEnd,
    annotationDecorations,
    lexiconDecorations,
  );

  const parts: React.ReactNode[] = [];

  for (let index = 0; index < breakpoints.length - 1; index += 1) {
    const segStart = breakpoints[index];
    const segEnd = breakpoints[index + 1];

    if (segEnd <= segStart) continue;

    const segText = text.slice(segStart, segEnd);
    const key = `${segStart}-${segEnd}`;

    const annotation = annotationDecorations.find(
      (d) => d.start <= segStart && d.end >= segEnd,
    );

    const lexiconMatch = context.isAssistModeActive
      ? lexiconDecorations.find((d) => d.start <= segStart && d.end >= segEnd)
      : undefined;

    if (!annotation && !lexiconMatch) {
      parts.push(segText);
      continue;
    }

    if (annotation?.kind === "evidence") {
      // Evidence always wins outright, unchanged from before Batch 4.1 —
      // the two features don't co-occur in practice (evidence display
      // belongs to Exam/Review; Teacher Lexicon only renders pre-submit
      // Practice), so this is not a case Batch 4.1 needed to compose.
      parts.push(
        <mark
          key={`evidence-${key}`}
          id="active-evidence-hit"
          className={styles.activeEvidenceHighlight}
        >
          <span className={styles.activeEvidenceBadge}>
            Evidence for Q{context.activeEvidence?.questionNumber}
          </span>
          {segText}
        </mark>,
      );
      continue;
    }

    // Mode-based visual priority (not composition): whenever a Teacher
    // Lexicon span is active here — whether or not a learner annotation
    // also covers it — Teacher Lexicon owns the segment's rendering
    // outright. This is presentation-only: the learner's stored
    // highlight/note (`annotation`) is never mutated, just temporarily not
    // the thing drawn on screen. When Assist Mode is off, lexiconMatch is
    // already undefined (see the isAssistModeActive gate above), so the
    // annotation branch below takes over and the learner's original
    // highlight/note reappears exactly as authored — no separate "restore"
    // step needed.
    if (lexiconMatch) {
      parts.push(
        renderLexiconOnlyMark(
          lexiconMatch.hint,
          segText,
          key,
          context,
          annotation ? { annotation, renderedNoteBadgeIds } : undefined,
        ),
      );
      continue;
    }

    parts.push(
      renderAnnotationMark(
        annotation as AnnotationDecoration,
        segStart,
        segEnd,
        segText,
        key,
        context,
        renderedNoteBadgeIds,
      ),
    );
  }

  return parts;
}

// Generic word-count truncation, not a hint-specific helper — normalizes
// whitespace, keeps the first `maxWords` whole words (never cuts mid-word),
// and appends an ellipsis only when something was actually dropped. Used to
// preview a Sentence Help hint's authored text in its unlock confirmation
// without rendering the whole sentence.
function truncateToWords(text: string, maxWords: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  const words = normalized.split(" ");

  if (words.length <= maxWords) return normalized;

  return `${words.slice(0, maxWords).join(" ")}…`;
}

function getCreditLabel(cost: number): string {
  return `${cost} credit${cost === 1 ? "" : "s"}`;
}

function getSentenceTriggerTitle(hint: SentenceHelpHint) {
  if (!hint.isRevealed) {
    return hint.canAfford
      ? `Unlock Sentence Help (costs ${hint.cost} credit${hint.cost === 1 ? "" : "s"})`
      : "Not enough Assist Credits";
  }

  return hint.isExpanded ? "Collapse Sentence Help" : "Expand Sentence Help";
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
  teacherLexiconHints,
  onSelectTeacherLexiconHint,
  onConfirmTeacherLexiconHint,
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
        {paragraphs.map((paragraph) => {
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

          const teacherLexiconHintsForParagraph = isAssistModeActive
            ? (teacherLexiconHints ?? []).filter(
                (hint) => hint.paragraphId === paragraph.id,
              )
            : [];

          const annotationDecorations = computeAnnotationDecorations(
            paragraph.text,
            paragraph.id,
            activeEvidence,
            savedAnnotations,
            showSavedAnnotations,
          );

          const { accepted: lexiconDecorations, suppressedHintIds } =
            computeLexiconDecorations(
              paragraph.text,
              paragraph.id,
              teacherLexiconHintsForParagraph,
            );

          const fallbackTeacherLexiconHints = teacherLexiconHintsForParagraph.filter(
            (hint) => suppressedHintIds.includes(hint.id),
          );

          const rangeContext: RenderRangeContext = {
            paragraphId: paragraph.id,
            activeEvidence,
            selectedAnnotationId,
            onSelectAnnotation,
            isAssistModeActive,
            pendingHintId,
            onSelectTeacherLexiconHint,
          };

          // Shared across every row (and the flat fallback) of this one
          // paragraph so a note that happens to be split by an overlapping
          // Teacher Lexicon span still shows its "Note" badge exactly once.
          const renderedNoteBadgeIds = new Set<string>();

          // Guided Reading: only attempted while Assist Mode is on, and
          // only used if every sentence in this paragraph resolves safely
          // (see computeSentenceRows). Otherwise this paragraph renders as
          // one continuous block, exactly like Assist Mode off — never a
          // partially-split layout.
          const sentenceRows = isAssistModeActive
            ? computeSentenceRows(
                paragraph.text,
                paragraph.id,
                sentenceHintsForParagraph,
              )
            : null;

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
                {formatParagraphLabel(paragraph.label)}
                {isAssistModeActive && gistHint ? (
                  // Same intentional not-disabled-by-afford pattern as the
                  // other hint affordances — the Unlock button in the
                  // confirm prompt below is the real purchase gate. Cost is
                  // disclosed there, not repeated on this trigger — see the
                  // toolbar Hint Cost guide for the price list.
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
                      : "💡 Gist"}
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
                        {/* Reuses the exact same canonical label as the
                            paragraph header above (via formatParagraphLabel)
                            rather than recomputing any numbering/lettering
                            of its own, so this can never drift from what
                            the learner is already looking at. */}
                        Unlock {formatParagraphLabel(paragraph.label)} Gist ·{" "}
                        {getCreditLabel(gistHint.cost)}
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

              {sentenceRows ? (
                <div
                  className={`${styles.paragraphText} ${styles.paragraphTextRows}`}
                  data-passage-text="true"
                >
                  {sentenceRows.map((row) => (
                    <p
                      key={`row-${row.start}-${row.end}`}
                      className={styles.sentenceRow}
                    >
                      {row.hint ? (
                        <button
                          type="button"
                          className={styles.sentenceRowTrigger}
                          onClick={() => onSelectSentenceHelp?.(row.hint!.id)}
                          aria-expanded={isSentenceHintRegionVisible(
                            row.hint,
                            isAssistModeActive,
                            pendingHintId,
                          )}
                          aria-controls={`sentence-help-strip-${row.hint.id}`}
                          data-annotation-ui="true"
                          title={getSentenceTriggerTitle(row.hint)}
                        >
                          💬
                        </button>
                      ) : null}
                      <span className={styles.sentenceRowText}>
                        {renderComposedWindow(
                          paragraph.text,
                          row.start,
                          row.end,
                          annotationDecorations,
                          lexiconDecorations,
                          rangeContext,
                          renderedNoteBadgeIds,
                        )}
                      </span>
                    </p>
                  ))}
                </div>
              ) : (
                <p className={styles.paragraphText} data-passage-text="true">
                  {renderComposedWindow(
                    paragraph.text,
                    0,
                    paragraph.text.length,
                    annotationDecorations,
                    lexiconDecorations,
                    rangeContext,
                    renderedNoteBadgeIds,
                  )}
                </p>
              )}

              {isAssistModeActive && fallbackTeacherLexiconHints.length > 0 ? (
                <div className={styles.teacherLexiconFallbackRow}>
                  {fallbackTeacherLexiconHints.map((hint) => {
                    const isLocked = !hint.isRevealed;
                    const isRegionVisible = isTeacherLexiconRegionVisible(
                      hint,
                      isAssistModeActive,
                      pendingHintId,
                    );

                    return (
                      <button
                        key={hint.id}
                        type="button"
                        className={`${styles.teacherLexiconFallbackButton} ${
                          isLocked
                            ? styles.teacherLexiconTermLocked
                            : styles.teacherLexiconTermUnlocked
                        }`}
                        onClick={() => onSelectTeacherLexiconHint?.(hint.id)}
                        aria-expanded={isRegionVisible}
                        aria-controls={`teacher-lexicon-strip-${hint.id}`}
                        data-annotation-ui="true"
                        title={
                          isLocked
                            ? hint.canAfford
                              ? `Unlock vocabulary hint (costs ${hint.cost} credit${
                                  hint.cost === 1 ? "" : "s"
                                })`
                              : "Not enough Assist Credits"
                            : hint.isExpanded
                              ? "Collapse vocabulary hint"
                              : "Expand vocabulary hint"
                        }
                      >
                        {hint.text}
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
                              Unlock Sentence Help · “
                              {truncateToWords(hint.text, 7)}” ·{" "}
                              {getCreditLabel(hint.cost)}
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

              {teacherLexiconHintsForParagraph.length > 0 ? (
                <div className={styles.teacherLexiconStripList}>
                  {teacherLexiconHintsForParagraph.map((hint) => {
                    const isRegionVisible = isTeacherLexiconRegionVisible(
                      hint,
                      isAssistModeActive,
                      pendingHintId,
                    );

                    return (
                      <div
                        key={hint.id}
                        id={`teacher-lexicon-strip-${hint.id}`}
                        hidden={!isRegionVisible}
                        className={styles.teacherLexiconStrip}
                      >
                        {pendingHintId === hint.id ? (
                          <div className={styles.hintConfirmPrompt}>
                            <p className={styles.hintConfirmPromptText}>
                              Teacher Lexicon · “{hint.text}” ·{" "}
                              {getCreditLabel(hint.cost)}
                            </p>
                            <div className={styles.hintConfirmActions}>
                              {/* The natively-disabled Unlock button is the
                                  real zero-credit gate — opening this prompt
                                  never spends anything on its own. */}
                              <button
                                type="button"
                                className={styles.hintConfirmButton}
                                onClick={() =>
                                  onConfirmTeacherLexiconHint?.(hint.id)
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
                            <p className={styles.teacherLexiconStripTerm}>
                              {hint.text}
                            </p>
                            <p className={styles.teacherLexiconStripLabel}>
                              Simple English
                            </p>
                            <p className={styles.teacherLexiconStripEn}>
                              {hint.simpleMeaningEn}
                            </p>
                            <p className={styles.teacherLexiconStripLabel}>
                              Tiếng Việt
                            </p>
                            <p className={styles.teacherLexiconStripVi}>
                              {hint.meaningVi}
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
