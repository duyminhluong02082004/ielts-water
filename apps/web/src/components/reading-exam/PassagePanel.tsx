import { useEffect, useRef } from "react";
import type React from "react";
import type { AttemptAnnotation } from "../../types/learning.types";
import {
  isPassageManualLexiconSelection,
  type ManualLexiconSelection,
} from "../../types/readingStudy.types";
import type { TeacherLexiconHint } from "../../lib/reading-exam/practiceAssistEconomy";
import { formatParagraphLabel } from "../../lib/reading/paragraphLabel";
import { isGenuineClick } from "../../lib/reading-exam/selectionGuards";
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
  // RD-09: Review-only — the canonical sentence-breakdown id (never the
  // namespaced hint id above), needed as PassageManualLexiconSelection's
  // sentenceId when saving this sentence to My Lexicon. Undefined in every
  // Practice call site, same convention as isSavedToMyLexicon below.
  breakdownId?: string;
  // RD-09: Review-only — whether this sentence already has a matching
  // PASSAGE ManualLexiconSelection (paragraphId + sentenceId). Undefined in
  // every Practice call site (no My Lexicon save affordance pre-submit).
  isSavedToMyLexicon?: boolean;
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
  // RD-09: Review-only Save/Saved toggle for a revealed Sentence Help item.
  // Omit entirely (as every Practice call site already does) to render no
  // save affordance at all — the same "no prop, no UI" convention every
  // other optional Assist capability in this file already follows.
  onToggleSaveSentenceHelpHint?: (hint: SentenceHelpHint) => void;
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
  // RD-09: Review-only Save/Saved toggle for a revealed Teacher Lexicon
  // entry — same "omit the prop, get no UI" convention as
  // onToggleSaveSentenceHelpHint above. Practice never passes this.
  onToggleSaveTeacherLexiconHint?: (hint: TeacherLexiconHint) => void;
  onCancelPendingHint?: () => void;
  // RD-16: paragraph-scoped "Collapse help" — collapses every currently
  // expanded Gist/Sentence Help/Teacher Lexicon item belonging to this one
  // paragraph. Never charges/refunds and never revokes isRevealed
  // entitlement; the caller owns that distinction (see ReadingExamPage's/
  // the Review page's handleCollapseParagraphHelp). Shared by both Practice
  // and Review — both already own the same three local expanded Sets this
  // ultimately clears a paragraph-scoped subset of.
  onCollapseParagraphHelp?: (paragraphId: string) => void;
  // RD-06: post-submit-only Manual Lexicon Selection annotations. Every
  // existing caller (active Practice/Exam attempts) simply never passes
  // these, so this whole path stays inert there — additive only, nothing
  // above this line changes behavior.
  manualLexiconSelections?: ManualLexiconSelection[];
  onSelectManualLexiconSelection?: (payload: {
    selectionId: string;
    rect: {
      top: number;
      left: number;
      right: number;
      bottom: number;
      width: number;
      height: number;
    };
  }) => void;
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

// RD-06: a saved post-submit vocabulary-capture selection, rendered as its
// own inline mark — deliberately not merged into AnnotationDecoration
// (evidence/highlight/note) so it can never be visually mistaken for a
// pre-submit learner highlight/note, and never merged into LexiconDecoration
// so it can never be mistaken for authored Teacher Lexicon content.
type ManualLexiconDecoration = {
  start: number;
  end: number;
  selection: ManualLexiconSelection;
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

// RD-06 correction pass: evidence is computed on its own (it's always a
// single 0-or-1 value, never a collection), so its range can be handed both
// to computeManualLexiconDecorations (which must yield to it) and to
// computeAnnotationDecorations below (which still renders it exactly as
// before) without duplicating the lookup.
function computeEvidenceDecoration(
  text: string,
  activeEvidence: ActiveEvidence | null | undefined,
): { start: number; end: number } | null {
  const evidence = activeEvidence?.text.trim();

  if (!evidence) return null;

  const start = text.toLowerCase().indexOf(evidence.toLowerCase());

  return start === -1 ? null : { start, end: start + evidence.length };
}

function getAnnotationTypePriority(kind: AnnotationDecoration["kind"]) {
  return kind === "evidence" ? 0 : 1;
}

// Second correction pass — actual root cause: the previous "priority" fix
// only ever broke ties between two candidates sharing the exact same start
// offset. The accept/reject pass sorts by START POSITION first, so a
// broad, EARLIER-starting learner highlight (e.g. start 10) still got
// accepted before a narrower, LATER-starting but higher-priority Evidence
// or Manual Lexicon range nested inside it (e.g. start 30) — which then
// got rejected outright as "overlapping an already-accepted decoration".
// That's the actual bug behind "Evidence can still be covered by a
// learner highlight": priority never resolved true nesting, only ties.
//
// Fix: Evidence (and any accepted Manual Lexicon range) is subtracted from
// every overlapping ordinary Highlight/Note BEFORE the accept/reject pass
// runs at all — via splitRangeAroundExclusions — so it structurally can't
// be covered, full stop, regardless of start order. A highlight spanning
// [10,60) with Evidence at [30,45) becomes two independent pieces, [10,30)
// and [45,60), each still carrying the SAME color/annotationId/noteText —
// still one highlight, just rendered as two non-contiguous marks. Nothing
// is deleted or hidden: the caller never sees anything beyond the pieces
// that survive splitting, but `savedAnnotations` itself is never touched.
//
// A NOTE whose entire range is consumed (zero pieces survive — no visible
// mark left at all) is returned separately via `fullyObscuredNotes` so the
// caller can still render it as a sibling badge next to Evidence, rather
// than losing it or nesting it inside Evidence's own mark (see
// renderFullyObscuredNoteBadge).
//
// What's left for the accept/reject pass afterward is only genuine
// highlight-vs-highlight / note-vs-note mutual overlaps (two different
// learner selections covering the same text) — the case that pass was
// actually designed for. Teacher Lexicon is computed entirely separately
// (computeLexiconDecorations) and is never part of any of this, so it can
// never suppress or be suppressed by a learner's own annotation.
function splitRangeAroundExclusions(
  range: { start: number; end: number },
  exclusions: { start: number; end: number }[],
): { start: number; end: number }[] {
  let pieces: { start: number; end: number }[] = [range];

  for (const exclusion of exclusions) {
    const nextPieces: { start: number; end: number }[] = [];

    for (const piece of pieces) {
      if (exclusion.end <= piece.start || exclusion.start >= piece.end) {
        nextPieces.push(piece);
        continue;
      }

      if (exclusion.start > piece.start) {
        nextPieces.push({ start: piece.start, end: exclusion.start });
      }

      if (exclusion.end < piece.end) {
        nextPieces.push({ start: exclusion.end, end: piece.end });
      }
    }

    pieces = nextPieces;
  }

  return pieces.filter((piece) => piece.end > piece.start);
}

function computeAnnotationDecorations(
  text: string,
  paragraphId: string,
  evidenceDecoration: { start: number; end: number } | null,
  savedAnnotations: AttemptAnnotation[],
  showSavedAnnotations: boolean,
  manualLexiconAcceptedRanges: { start: number; end: number }[],
): { decorations: AnnotationDecoration[]; fullyObscuredNotes: AttemptAnnotation[] } {
  const rawCandidates: AnnotationDecoration[] = [];
  const fullyObscuredNotes: AttemptAnnotation[] = [];
  const exclusions = evidenceDecoration
    ? [evidenceDecoration, ...manualLexiconAcceptedRanges]
    : manualLexiconAcceptedRanges;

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
        start = findNonOverlappingTextIndex(text, selectedText, rawCandidates);
        end = start === -1 ? -1 : start + selectedText.length;
      }

      if (start === -1 || end === -1) continue;

      const pieces = splitRangeAroundExclusions({ start, end }, exclusions);

      if (pieces.length === 0) {
        // Fully covered by Evidence — no visible mark left. Only Evidence
        // (not a Manual Lexicon collision) gets the sibling-badge
        // treatment here; that's the case this correction pass is about.
        if (annotation.type === "NOTE" && evidenceDecoration) {
          fullyObscuredNotes.push(annotation);
        }
        continue;
      }

      for (const piece of pieces) {
        rawCandidates.push({
          kind: annotation.type === "NOTE" ? "note" : "highlight",
          start: piece.start,
          end: piece.end,
          color: annotation.color,
          noteText: annotation.noteText,
          annotationId: annotation.id,
        });
      }
    }
  }

  if (evidenceDecoration) {
    rawCandidates.push({ kind: "evidence", ...evidenceDecoration });
  }

  // Evidence (and Manual Lexicon) can no longer overlap anything here by
  // construction — this only ever resolves genuine highlight-vs-highlight
  // or note-vs-note mutual overlaps now.
  const sorted = [...rawCandidates].sort((a, b) => {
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

  return { decorations: accepted, fullyObscuredNotes };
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

// RD-06 correction pass: candidates come straight from
// ManualLexiconSelection.startOffset/endOffset (already captured at save
// time — see ReviewVocabularySelection), never re-derived by re-searching
// paragraph text, so this can't drift onto the wrong occurrence of a
// repeated phrase.
//
// Priority is now Evidence > Manual Lexicon > ordinary learner
// Highlight/Note (owner-directed correction — a saved Manual Lexicon
// occurrence must stay discoverable, so it no longer yields to an ordinary
// highlight/note; computeAnnotationDecorations is the other half of this —
// it now yields to accepted Manual Lexicon ranges). A candidate only ever
// falls back to `overlapped` (badge-only, no inline mark) against Evidence
// or an active Teacher Lexicon span — both still outrank it, and both are
// rendered by dedicated interactive elements this must never nest inside
// (avoids invalid/unsafe nested interactive DOM). `overlapped` entries are
// NOT hidden: renderComposedWindow still renders an adjacent, non-nested
// 🔖 badge for each of them (see renderManualLexiconOverlapBadge), so the
// selection stays visually discoverable and clickable even in a collision.
// Either way the selection stays fully saved and manageable from the
// Manual Selections / My Lexicon tabs.
function computeManualLexiconDecorations(
  text: string,
  paragraphId: string,
  manualLexiconSelections: ManualLexiconSelection[],
  evidenceDecoration: { start: number; end: number } | null,
  lexiconDecorations: LexiconDecoration[],
): { accepted: ManualLexiconDecoration[]; overlapped: ManualLexiconDecoration[] } {
  const candidates: ManualLexiconDecoration[] = [];

  for (const selection of manualLexiconSelections) {
    // Batch 4: manualLexiconSelections is now lesson-scoped, not
    // passage-scoped — it can include question-side selections, which have
    // no paragraphId at all. This paragraph-rendering function only ever
    // decorates passage text, so it must filter those out first rather
    // than accessing a field that doesn't exist on that variant.
    if (!isPassageManualLexiconSelection(selection)) continue;
    if (selection.paragraphId !== paragraphId) continue;

    const { startOffset: start, endOffset: end } = selection;

    // Records saved before startOffset/endOffset existed (or any record
    // that somehow fails a bounds check against the current paragraph
    // text) fail gracefully: no inline mark, never a crash — the
    // selection is still fully manageable from the Manual Selections /
    // My Lexicon tabs.
    if (typeof start !== "number" || typeof end !== "number") continue;
    if (start < 0 || end > text.length || end <= start) continue;

    candidates.push({ start, end, selection });
  }

  const sorted = [...candidates].sort((a, b) => a.start - b.start);
  const accepted: ManualLexiconDecoration[] = [];
  const overlapped: ManualLexiconDecoration[] = [];

  for (const candidate of sorted) {
    const overlapsHigherPriority =
      Boolean(
        evidenceDecoration &&
          candidate.start < evidenceDecoration.end &&
          candidate.end > evidenceDecoration.start,
      ) ||
      lexiconDecorations.some(
        (d) => candidate.start < d.end && candidate.end > d.start,
      ) ||
      accepted.some((d) => candidate.start < d.end && candidate.end > d.start);

    if (overlapsHigherPriority) {
      overlapped.push(candidate);
    } else {
      accepted.push(candidate);
    }
  }

  return { accepted, overlapped };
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
  onSelectManualLexiconSelection?: (payload: {
    selectionId: string;
    rect: {
      top: number;
      left: number;
      right: number;
      bottom: number;
      width: number;
      height: number;
    };
  }) => void;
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

function openManualLexiconSelection(
  target: HTMLElement,
  selectionId: string,
  onSelectManualLexiconSelection: RenderRangeContext["onSelectManualLexiconSelection"],
) {
  const rect = target.getBoundingClientRect();

  onSelectManualLexiconSelection?.({
    selectionId,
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

// isGenuineClick lives in lib/reading-exam/selectionGuards.ts — same
// signal SelectionToolbar's own mouseup handler already uses to decide
// whether a gesture was a selection, reused here (not reinvented) so a
// learner dragging through or across a highlighted vocabulary span
// (including one that overlaps their own highlight) to select passage
// text is never misread as a click on it. Task 09 reuses the same helper
// for the analogous Multiple Choice / Multiple Selection label problem.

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
      // RD-08: not unique — a multi-span term (see this function's own
      // doc comment) renders more than one <mark> for the same hint.id,
      // and the Cancel-return lookup only needs any one of them, so a
      // data attribute (not `id`) is deliberate here.
      data-hint-trigger-id={hint.id}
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

// RD-06: the saved vocabulary-capture mark. Visually distinct from both
// Teacher Lexicon (purple) and every AttemptAnnotation highlight/note color
// (yellow/green/blue/pink) by design — see .manualLexiconMark's own comment
// in readingExam.module.css. Clicking anywhere on the mark (or its badge —
// no nested control here, unlike the Teacher-Lexicon note-badge case) opens
// the same SavedManualNotePopover Study Mode already uses for View/Edit/
// Delete.
function renderManualLexiconMark(
  decoration: ManualLexiconDecoration,
  segText: string,
  key: string,
  context: RenderRangeContext,
): React.ReactNode {
  function open(target: HTMLElement) {
    openManualLexiconSelection(
      target,
      decoration.selection.id,
      context.onSelectManualLexiconSelection,
    );
  }

  return (
    <mark
      key={`manual-lexicon-${key}`}
      className={styles.manualLexiconMark}
      role="button"
      tabIndex={0}
      title="Saved to My Lexicon — click to view"
      data-passage-annotation="true"
      onClick={(event) => {
        event.stopPropagation();
        open(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;

        event.preventDefault();
        open(event.currentTarget);
      }}
    >
      {segText}
      <span className={styles.manualLexiconBadge} data-annotation-ui="true">
        🔖
      </span>
    </mark>
  );
}

// RD-06 correction pass: fallback for a Manual Lexicon selection whose
// range lost to a higher-priority decoration (Evidence or an active
// Teacher Lexicon span) — rendered as a SIBLING right after the owning
// segment, never nested inside the other decoration's own interactive
// mark/button, so there's no invalid/unsafe nested-interactive-element
// risk. Still independently clickable and opens the same View/Edit/Delete
// popover as the full mark. This is the "boundary marker adjacent to the
// range" fallback — the owning decoration's own rendering is completely
// untouched.
function renderManualLexiconOverlapBadge(
  decoration: ManualLexiconDecoration,
  key: string,
  context: RenderRangeContext,
): React.ReactNode {
  function open(target: HTMLElement) {
    openManualLexiconSelection(
      target,
      decoration.selection.id,
      context.onSelectManualLexiconSelection,
    );
  }

  return (
    <span
      key={`manual-lexicon-overlap-${key}`}
      className={styles.manualLexiconOverlapBadge}
      role="button"
      tabIndex={0}
      title="Saved to My Lexicon — click to view"
      data-annotation-ui="true"
      onClick={(event) => {
        event.stopPropagation();
        open(event.currentTarget);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;

        event.preventDefault();
        open(event.currentTarget);
      }}
    >
      🔖
    </span>
  );
}

// Second correction pass: a learner Note whose entire range was consumed
// by Evidence (splitRangeAroundExclusions returned zero pieces — nothing
// left to render as the note's own mark) still needs to stay discoverable
// without nesting its UI inside Evidence's mark. Rendered as a plain,
// non-interactive sibling badge (View/Edit stays reachable from the Notes
// panel / attempt history — this is a small discoverability affordance,
// not a second editing surface) immediately after Evidence's own mark.
function renderFullyObscuredNoteBadge(
  note: AttemptAnnotation,
  key: string,
): React.ReactNode {
  return (
    <span
      key={`evidence-obscured-note-${key}-${note.id}`}
      className={styles.evidenceObscuredNoteBadge}
      data-annotation-ui="true"
      title={note.noteText ? `Saved note: ${note.noteText}` : "Saved note"}
    >
      Note
    </span>
  );
}

function computeBreakpoints(
  windowStart: number,
  windowEnd: number,
  annotationDecorations: AnnotationDecoration[],
  lexiconDecorations: LexiconDecoration[],
  manualLexiconAccepted: ManualLexiconDecoration[],
  manualLexiconOverlapped: ManualLexiconDecoration[],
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

  for (const d of manualLexiconAccepted) {
    if (d.end <= windowStart || d.start >= windowEnd) continue;

    points.add(Math.max(d.start, windowStart));
    points.add(Math.min(d.end, windowEnd));
  }

  // Overlapped ranges don't own a segment, but their end still needs to be
  // a clean cut point so the render loop can reliably detect "the owning
  // segment for this overlapped selection just ended here" and append its
  // adjacent badge in the right place.
  for (const d of manualLexiconOverlapped) {
    if (d.end <= windowStart || d.start >= windowEnd) continue;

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
  manualLexiconAccepted: ManualLexiconDecoration[],
  manualLexiconOverlapped: ManualLexiconDecoration[],
  fullyObscuredNotes: AttemptAnnotation[],
  context: RenderRangeContext,
  renderedNoteBadgeIds: Set<string>,
): React.ReactNode[] {
  const breakpoints = computeBreakpoints(
    windowStart,
    windowEnd,
    annotationDecorations,
    lexiconDecorations,
    manualLexiconAccepted,
    manualLexiconOverlapped,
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

    // RD-06: mutually exclusive with `lexiconMatch` and with an evidence
    // `annotation` by construction — computeManualLexiconDecorations only
    // ever accepts a candidate that doesn't overlap Evidence or an active
    // Teacher Lexicon span. It CAN coexist with an ordinary (non-evidence)
    // highlight/note `annotation` — Manual Lexicon now outranks those (see
    // computeAnnotationDecorations), so manualMatch wins the segment below
    // when both are present.
    const manualMatch = manualLexiconAccepted.find(
      (d) => d.start <= segStart && d.end >= segEnd,
    );

    if (!annotation && !lexiconMatch && !manualMatch) {
      parts.push(segText);
    } else if (manualMatch) {
      parts.push(renderManualLexiconMark(manualMatch, segText, key, context));
    } else if (annotation?.kind === "evidence") {
      // Evidence always wins outright — now structurally guaranteed, not
      // just by priority: every overlapping learner Highlight/Note was
      // already split/clipped around this exact range before this render
      // pass ever ran (see computeAnnotationDecorations), so nothing else
      // can be nested inside or painted over these characters.
      parts.push(
        <mark
          key={`evidence-${key}`}
          id="active-evidence-hit"
          className={styles.activeEvidenceHighlight}
        >
          <span className={styles.activeEvidenceBadge} data-annotation-ui="true">
            Evidence for Q{context.activeEvidence?.questionNumber}
          </span>
          {segText}
        </mark>,
      );

      // A Note fully consumed by this exact Evidence range (nothing left
      // to render as its own mark) still surfaces here — as a sibling,
      // never nested inside the Evidence mark above.
      for (const note of fullyObscuredNotes) {
        parts.push(renderFullyObscuredNoteBadge(note, key));
      }
    } else if (lexiconMatch) {
      // Mode-based visual priority (not composition): whenever a Teacher
      // Lexicon span is active here — whether or not a learner annotation
      // also covers it — Teacher Lexicon owns the segment's rendering
      // outright. This is presentation-only: the learner's stored
      // highlight/note (`annotation`) is never mutated, just temporarily
      // not the thing drawn on screen. When Assist Mode is off,
      // lexiconMatch is already undefined (see the isAssistModeActive gate
      // above), so the annotation branch below takes over and the
      // learner's original highlight/note reappears exactly as authored —
      // no separate "restore" step needed.
      parts.push(
        renderLexiconOnlyMark(
          lexiconMatch.hint,
          segText,
          key,
          context,
          annotation ? { annotation, renderedNoteBadgeIds } : undefined,
        ),
      );
    } else {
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

    // RD-06 correction pass: a Manual Lexicon selection that lost its own
    // inline mark to Evidence or an active Teacher Lexicon span still gets
    // a small, non-nested, independently clickable badge right after the
    // segment that ends its range — see renderManualLexiconOverlapBadge.
    const overlapEndingHere = manualLexiconOverlapped.find(
      (d) => d.end === segEnd,
    );

    if (overlapEndingHere) {
      parts.push(
        renderManualLexiconOverlapBadge(overlapEndingHere, key, context),
      );
    }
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
  onToggleSaveSentenceHelpHint,
  teacherLexiconHints,
  onSelectTeacherLexiconHint,
  onConfirmTeacherLexiconHint,
  onToggleSaveTeacherLexiconHint,
  onCancelPendingHint,
  onCollapseParagraphHelp,
  manualLexiconSelections = [],
  onSelectManualLexiconSelection,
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

  // RD-08: bring a hint's unlock confirmation into clear view when it
  // opens, and — on Cancel only — return to the trigger that opened it.
  // Reuses the exact scrollIntoView({block:"center"}) pattern the
  // activeEvidence effect above already establishes for this same panel,
  // just keyed on pendingHintId instead. A successful Unlock also clears
  // pendingHintId, but must NOT re-scroll (the revealed content already
  // replaces the confirm prompt in the same strip the learner is already
  // looking at) — the only way to tell the two apart from here is whether
  // the hint that WAS pending ended up revealed, since PassagePanel isn't
  // otherwise told which of Unlock/Cancel fired.
  const previousPendingHintIdRef = useRef<string | null>(null);

  useEffect(() => {
    const previousPendingHintId = previousPendingHintIdRef.current;
    previousPendingHintIdRef.current = pendingHintId ?? null;

    if (pendingHintId) {
      const timeoutId = window.setTimeout(() => {
        // RD-13 originally used "nearest" here instead of "center", since a
        // prompt near the end of a passage has too little content below it
        // for the container to truly center it, leaving it partially
        // outside #passage-scroll-area with "center". But "nearest" is a
        // no-op whenever the trigger (and thus the prompt right below it)
        // is already anywhere on-screen — which left the confirm prompt
        // wherever the learner happened to be scrolled to, often high up
        // in the viewport. RD-17: "end" always aligns the prompt's bottom
        // edge with the container's, landing it consistently in the lower,
        // convenient interaction area regardless of the trigger's starting
        // position, while still guaranteeing full visibility the same way
        // "nearest" did (see .paragraphGistStrip's own comment in
        // readingExam.module.css for the scroll-margin-bottom this alignment
        // relies on to clear the fixed .questionNavigator bar). A prompt
        // genuinely at the very top of the passage still can't be pushed
        // any lower than the container's own scroll-top-0 floor — that's an
        // unavoidable physical limit shared by every block value, not a
        // regression. Cancel-return below is untouched and stays at
        // "center".
        document
          .querySelector(`[data-hint-strip-id="${pendingHintId}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "end" });
      }, 80);

      return () => window.clearTimeout(timeoutId);
    }

    if (!previousPendingHintId) return;

    const wasRevealed =
      paragraphGistHints?.some(
        (hint) => hint.id === previousPendingHintId && hint.isRevealed,
      ) ||
      sentenceHelpHints?.some(
        (hint) => hint.id === previousPendingHintId && hint.isRevealed,
      ) ||
      teacherLexiconHints?.some(
        (hint) => hint.id === previousPendingHintId && hint.isRevealed,
      );

    if (wasRevealed) return;

    const timeoutId = window.setTimeout(() => {
      document
        .querySelector(`[data-hint-trigger-id="${previousPendingHintId}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);

    return () => window.clearTimeout(timeoutId);
  }, [pendingHintId, paragraphGistHints, sentenceHelpHints, teacherLexiconHints]);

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
        className={`${styles.panelBody} ${
          activeEvidence ? styles.evidenceSpotlightActive : ""
        }`}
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

          // RD-13: markers (computeSentenceRows) and the Sentence N label
          // already use canonical reading-order position; this strip list is
          // the one remaining place that still followed raw authored
          // sentenceBreakdowns order. Sorting by the same sentenceOrdinal
          // the label already displays — never re-deriving position via
          // text search — keeps the two in agreement. A hint with no
          // resolved ordinal sorts after every ordinal-bearing one instead
          // of collapsing to the front, since 0 would incorrectly outrank
          // "Sentence 1".
          const sentenceHintsForParagraph = (sentenceHelpHints ?? [])
            .filter((hint) => hint.paragraphId === paragraph.id)
            .sort(
              (a, b) =>
                (a.sentenceOrdinal ?? Number.POSITIVE_INFINITY) -
                (b.sentenceOrdinal ?? Number.POSITIVE_INFINITY),
            );

          // RD-13: same reasoning as sentenceHintsForParagraph above —
          // computeLexiconDecorations already sorts by span start for inline
          // marker placement (order-independent input), but this strip list
          // rendered straight from authored lexiconEntries/occurrence order
          // until now. Uses the earliest already-computed span start per
          // hint (never re-searches paragraph text); a hint with no spans
          // sorts after every positioned hint rather than the front.
          const teacherLexiconHintsForParagraph = isAssistModeActive
            ? (teacherLexiconHints ?? [])
                .filter((hint) => hint.paragraphId === paragraph.id)
                .sort((a, b) => {
                  const aStart =
                    a.spans.length > 0
                      ? Math.min(...a.spans.map((span) => span.start))
                      : Number.POSITIVE_INFINITY;
                  const bStart =
                    b.spans.length > 0
                      ? Math.min(...b.spans.map((span) => span.start))
                      : Number.POSITIVE_INFINITY;

                  return aStart - bStart;
                })
            : [];

          // RD-06 correction pass: strict computation order — Evidence,
          // then Manual Lexicon (yields only to Evidence + active Teacher
          // Lexicon), then ordinary learner Highlight/Note (yields to both
          // Evidence and accepted Manual Lexicon ranges). See
          // computeAnnotationDecorations'/computeManualLexiconDecorations'
          // own doc comments for why this order, not a circular one, is
          // required.
          const evidenceDecoration = computeEvidenceDecoration(
            paragraph.text,
            activeEvidence,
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

          const { accepted: manualLexiconAccepted, overlapped: manualLexiconOverlapped } =
            computeManualLexiconDecorations(
              paragraph.text,
              paragraph.id,
              manualLexiconSelections,
              evidenceDecoration,
              lexiconDecorations,
            );

          const { decorations: annotationDecorations, fullyObscuredNotes } =
            computeAnnotationDecorations(
              paragraph.text,
              paragraph.id,
              evidenceDecoration,
              savedAnnotations,
              showSavedAnnotations,
              manualLexiconAccepted,
            );

          const rangeContext: RenderRangeContext = {
            paragraphId: paragraph.id,
            activeEvidence,
            selectedAnnotationId,
            onSelectAnnotation,
            isAssistModeActive,
            pendingHintId,
            onSelectTeacherLexiconHint,
            onSelectManualLexiconSelection,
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

          // RD-16: paragraph-scoped "Collapse help" only renders while this
          // paragraph actually has something expanded to collapse — reread
          // on every render (not stored state) so it disappears the instant
          // the last item in the paragraph collapses, whether that happened
          // via this control or an individual trigger.
          const hasExpandedHelpInParagraph =
            Boolean(gistHint?.isRevealed && gistHint?.isExpanded) ||
            sentenceHintsForParagraph.some(
              (hint) => hint.isRevealed && hint.isExpanded,
            ) ||
            teacherLexiconHintsForParagraph.some(
              (hint) => hint.isRevealed && hint.isExpanded,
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
                    data-hint-trigger-id={gistHint.id}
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

              {isAssistModeActive && hasExpandedHelpInParagraph ? (
                <div className={styles.paragraphCollapseHelpRow}>
                  <button
                    type="button"
                    className={styles.paragraphCollapseHelpButton}
                    onClick={() => onCollapseParagraphHelp?.(paragraph.id)}
                    title="Collapse expanded Study Help in this paragraph"
                    data-annotation-ui="true"
                  >
                    Collapse help
                  </button>
                </div>
              ) : null}

              {gistHint ? (
                <div
                  id={`paragraph-gist-strip-${paragraph.id}`}
                  data-hint-strip-id={gistHint.id}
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
                          className={
                            row.hint.isRevealed
                              ? `${styles.sentenceRowTrigger} ${styles.sentenceRowTriggerRevealed}`
                              : styles.sentenceRowTrigger
                          }
                          onClick={() => onSelectSentenceHelp?.(row.hint!.id)}
                          aria-expanded={isSentenceHintRegionVisible(
                            row.hint,
                            isAssistModeActive,
                            pendingHintId,
                          )}
                          aria-controls={`sentence-help-strip-${row.hint.id}`}
                          data-hint-trigger-id={row.hint.id}
                          data-annotation-ui="true"
                          title={getSentenceTriggerTitle(row.hint)}
                        >
                          {row.hint.isRevealed
                            ? row.hint.isExpanded
                              ? "▲"
                              : "▼"
                            : "💬"}
                        </button>
                      ) : null}
                      <span className={styles.sentenceRowText}>
                        {renderComposedWindow(
                          paragraph.text,
                          row.start,
                          row.end,
                          annotationDecorations,
                          lexiconDecorations,
                          manualLexiconAccepted,
                          manualLexiconOverlapped,
                          fullyObscuredNotes,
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
                    manualLexiconAccepted,
                    manualLexiconOverlapped,
                    fullyObscuredNotes,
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
                        data-hint-trigger-id={hint.id}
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
                        data-hint-strip-id={hint.id}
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
                            {onToggleSaveSentenceHelpHint ? (
                              <button
                                type="button"
                                className={
                                  hint.isSavedToMyLexicon
                                    ? styles.hintSaveButtonActive
                                    : styles.hintSaveButton
                                }
                                onClick={() =>
                                  onToggleSaveSentenceHelpHint(hint)
                                }
                                data-annotation-ui="true"
                              >
                                {hint.isSavedToMyLexicon
                                  ? "Saved to My Lexicon ✓"
                                  : "Save to My Lexicon"}
                              </button>
                            ) : null}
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
                        data-hint-strip-id={hint.id}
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
                            {onToggleSaveTeacherLexiconHint ? (
                              <button
                                type="button"
                                className={
                                  hint.isSavedToMyLexicon
                                    ? styles.hintSaveButtonActive
                                    : styles.hintSaveButton
                                }
                                onClick={() =>
                                  onToggleSaveTeacherLexiconHint(hint)
                                }
                                data-annotation-ui="true"
                              >
                                {hint.isSavedToMyLexicon
                                  ? "Saved to My Lexicon ✓"
                                  : "Save to My Lexicon"}
                              </button>
                            ) : null}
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
