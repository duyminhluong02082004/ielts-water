import type React from "react";
import type { AnalysisField, AttemptAnnotation } from "../../types/learning.types";
import type { QuestionLanguageHelpTarget } from "../../types/reading.types";
import type { QuestionManualLexiconSelection } from "../../types/readingStudy.types";
import { getQuestionLanguageHelpHintId } from "../../lib/reading/questionLanguageHelp";
import {
  QuestionLanguageHelpUnit,
  type QuestionLanguageHelpUnitPaidState,
} from "./QuestionLanguageHelpUnit";
import styles from "../../styles/readingExam.module.css";

// Question Annotation (Task 09). Marks exactly one annotatable question-side
// text region — a group instruction, one question's stem, or one answer
// option — with the same data-* scheme SelectionToolbar reads back when
// capturing a NEW selection (see its getSelectionMeta). This component also
// renders any already-saved annotations that target this exact region as
// inline <mark> highlights/notes, reusing PassagePanel's saved-annotation
// CSS classes unchanged so the two surfaces look identical.
//
// Deliberately independent of PassagePanel's own decoration pipeline
// (evidence / Teacher Lexicon / Sentence Help composition) — questions have
// none of that, and forcing this through PassagePanel's machinery would
// make passage annotations depend on question-specific concerns, which the
// Task 09 brief explicitly rules out.
export type QuestionRegionDescriptor =
  | { kind: "instruction"; groupId: string }
  // A group-owned option with real prose (Multiple Selection's shared
  // checkbox options, Matching Headings' heading list) — belongs to the
  // GROUP, not to any one question. See QuestionAnnotationTarget's
  // GROUP_OPTION doc comment in types/learning.types.ts for why this is a
  // separate kind rather than an optional questionId on "option" below.
  | { kind: "group-option"; groupId: string; optionKey: string }
  | { kind: "stem"; questionId: number }
  | { kind: "option"; questionId: number; optionKey: string }
  // Batch 7: the question's own Evidence quote (renderReviewBox's
  // evidenceForDisplay). Owned by one question, keyed by questionId — see
  // QUESTION_EVIDENCE's doc comment in types/learning.types.ts.
  | { kind: "evidence"; questionId: number }
  // Batch 7: one rendered Question-Type Guidance body. `lang` is required
  // because bodyEn/bodyVi are two separate paragraphs with independent
  // offsets — see QUESTION_GUIDANCE's doc comment in types/learning.types.ts.
  | { kind: "guidance"; groupId: string; lang: "en" | "vi" }
  // Batch 9: Summary Completion's group-owned lead-in prose. See
  // SUMMARY_TEXT_BEFORE's doc comment in types/learning.types.ts.
  | { kind: "summary-text-before"; groupId: string }
  // Batch 9: the prose after one Summary Completion blank, owned by that
  // blank's own questionId. See SUMMARY_BLANK_TEXT_AFTER's doc comment in
  // types/learning.types.ts.
  | { kind: "summary-blank-text-after"; questionId: number }
  // Batch 9: one Analysis/learningReview scalar prose field. See
  // QUESTION_ANALYSIS's doc comment in types/learning.types.ts.
  | { kind: "analysis"; questionId: number; field: AnalysisField }
  // Batch 9: one optionCheck[] item's prose, keyed by its own natural
  // `option` value (the answer letter/value) — never array position. See
  // QUESTION_ANALYSIS_OPTION_CHECK's doc comment in types/learning.types.ts.
  | {
      kind: "analysis-option-check";
      questionId: number;
      optionKey: string;
      field: "whyTempting" | "whyNotBest";
    }
  // Batch 9: one keywordBridge[] item's one side, keyed by the pair's own
  // semantic value — never array position. See
  // QUESTION_ANALYSIS_KEYWORD_BRIDGE's doc comment in types/learning.types.ts.
  | {
      kind: "analysis-keyword-bridge";
      questionId: number;
      itemKey: string;
      side: "questionSide" | "passageSide";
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

// Question Language Help (V1). One resolved unit's render state, keyed by
// its own namespaced hint id in QuestionLanguageHelpContext below. Omit
// `paid` for free mode (post-submit Review) — see QuestionLanguageHelpUnit
// for what each mode renders.
export type QuestionLanguageHelpRenderUnit = {
  meaningVi: string;
  paid?: QuestionLanguageHelpUnitPaidState;
};

// One bundle-eligible pool's resolved render state (paid mode only — see
// QuestionLanguageHelpBundleTrigger). Read directly by QuestionGroupRenderer
// (group-owned pools: Matching Headings/Multiple Selection/Matching
// Features/Matching Sentence Endings) and MultipleChoiceQuestion
// (per-question stem+options pools) via bundlesByPoolId below, keyed by
// getGroupOptionPoolId(groupId) / getQuestionPoolId(questionId).
export type QuestionLanguageHelpBundleRenderState = {
  memberHintIds: string[];
  remainingCost: number;
  hasAnyRevealed: boolean;
  isFullyRevealed: boolean;
  canAfford: boolean;
  isPending: boolean;
  onSelect: () => void;
  onConfirm: () => void;
  onCancel: () => void;
};

// Built once per render pass (ReadingExamPage / AttemptReviewPage), not
// per QuestionAnnotationText call — every call site that might have
// Language Help receives the same Map references and looks itself up by
// the hint id (or pool id) its own region resolves to. A region with no
// entry in unitsByHintId (or no languageHelp prop at all) renders no
// affordance — graceful degrade, matching every other optional Assist
// content type. bundlesByPoolId is undefined entirely in free mode
// (post-submit Review never shows bundle actions — see
// QuestionLanguageHelpBundleTrigger's doc comment).
//
// RD-09: onToggleSaveUnit/isUnitSaved are Review-only and deliberately
// resolved here (render time), not precomputed alongside unitsByHintId —
// QuestionLanguageHelpEntry carries no English text of its own (see its
// own doc comment: it's resolved live from the region's canonical
// questionText/option string), and QuestionLexiconTarget's offsets can
// only be known once that resolved text's length is known. `text` below
// is exactly that already-resolved string, already in scope at this
// render, so isUnitSaved/onToggleSaveUnit both take it as a parameter
// instead of requiring the caller to duplicate text resolution just to
// pre-populate a per-unit flag. Omit both (as every Practice call site
// already omits `languageHelp` entirely, or passes paid units only) to
// render no save affordance at all.
export type QuestionLanguageHelpContext = {
  unitsByHintId: Map<string, QuestionLanguageHelpRenderUnit>;
  bundlesByPoolId?: Map<string, QuestionLanguageHelpBundleRenderState>;
  isUnitSaved?: (target: QuestionLanguageHelpTarget, resolvedText: string) => boolean;
  onToggleSaveUnit?: (params: {
    target: QuestionLanguageHelpTarget;
    resolvedText: string;
    meaningVi: string;
  }) => void;
};

// Batch 4: saved question-side Manual Lexicon marks. `selections` is the
// full lesson-scoped list of question-sourced selections, already gated by
// the caller exactly like languageHelp above (omit the whole prop — not
// just hide it visually — when My Lexicon mode is off or the surface isn't
// canonical Review; every call site treats "no manualLexicon prop" as
// "render no Manual Lexicon marks here", the same convention languageHelp
// already established). This component filters `selections` down to its
// own region via doesTargetMatchRegion — the same matcher already used for
// AttemptAnnotation.questionTarget, since QuestionLexiconTarget is
// structurally the same shape. onSelectManualLexiconSelection is a
// dedicated callback, not a repurposing of onSelectAnnotation — mirrors
// PassagePanel's own separate onSelectManualLexiconSelection prop rather
// than overloading the annotation-click path with a second meaning.
export type QuestionManualLexiconRenderContext = {
  selections: QuestionManualLexiconSelection[];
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

type QuestionAnnotationTextProps = {
  as?: "span" | "p" | "div";
  className?: string;
  text: string;
  region: QuestionRegionDescriptor;
  // Full attempt annotation list — this component filters to the ones
  // that target its own region. Passing the whole list (rather than
  // pre-filtering per call site) keeps every leaf component's prop surface
  // uniform regardless of question type.
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  // Omit (undefined) to render fully read-only — no click handler is
  // attached to any mark. This is how post-submit Review renders question
  // annotations: visible, never editable. See section 17 of the Task 09
  // brief.
  onSelectAnnotation?: (payload: AnnotationSelectionPayload) => void;
  // Question Language Help (V1). Omit entirely where the feature is off
  // for this render (Strict Exam pre-submit) — never touches selection or
  // annotation behavior either way (section 28 of the V1 audit: Language
  // Help is a structural, explicit affordance, never part of the
  // selection toolbar).
  languageHelp?: QuestionLanguageHelpContext;
  // Batch 4. See QuestionManualLexiconRenderContext above for the gating
  // convention.
  manualLexicon?: QuestionManualLexiconRenderContext;
};

// group instructions are deliberately excluded from Language Help
// (locked scope, section 7) — printed task instructions stay covered by
// the free "How to answer this" layer only.
//
// Batch 7: evidence and guidance are excluded for the same reason, plus a
// second one — neither has a QuestionLanguageHelpTarget scope at all (see
// QUESTION_EVIDENCE/QUESTION_GUIDANCE's doc comments in
// types/learning.types.ts), so returning null here is also what keeps this
// function type-safe against the final GROUP_OPTION fallback below, which
// only holds for the "group-option" kind.
//
// Batch 9: Summary Completion and Analysis regions are excluded for the
// same reason — none of the five new kinds has a QuestionLanguageHelpTarget
// scope, and this file's Language Help system was never extended to cover
// them (out of scope for Batch 9 — see the audit's Part C).
function getLanguageHelpTargetForRegion(
  region: QuestionRegionDescriptor,
): QuestionLanguageHelpTarget | null {
  if (region.kind === "instruction") return null;
  if (region.kind === "evidence") return null;
  if (region.kind === "guidance") return null;
  if (region.kind === "summary-text-before") return null;
  if (region.kind === "summary-blank-text-after") return null;
  if (region.kind === "analysis") return null;
  if (region.kind === "analysis-option-check") return null;
  if (region.kind === "analysis-keyword-bridge") return null;

  if (region.kind === "stem") {
    return { scope: "QUESTION_STEM", questionId: region.questionId };
  }

  if (region.kind === "option") {
    return {
      scope: "ANSWER_OPTION",
      questionId: region.questionId,
      optionKey: region.optionKey,
    };
  }

  return {
    scope: "GROUP_OPTION",
    groupId: region.groupId,
    optionKey: region.optionKey,
  };
}

// Batch 4: a discriminated union rather than a flat shape with optional
// fields — an annotation mark and a Manual Lexicon mark render and behave
// differently (color/note vs. a fixed "saved" style; onSelectAnnotation vs.
// onSelectManualLexiconSelection), so `kind` makes each render branch
// exhaustive instead of relying on which optional fields happen to be set.
type QuestionMarkDecoration =
  | {
      kind: "annotation";
      start: number;
      end: number;
      color?: AttemptAnnotation["color"];
      noteText?: string;
      isNote: boolean;
      annotationId: string;
    }
  | {
      kind: "manualLexicon";
      start: number;
      end: number;
      selectionId: string;
    };

function doesTargetMatchRegion(
  target: NonNullable<AttemptAnnotation["questionTarget"]>,
  region: QuestionRegionDescriptor,
): boolean {
  if (region.kind === "instruction") {
    return target.scope === "GROUP_INSTRUCTION" && target.groupId === region.groupId;
  }

  if (region.kind === "group-option") {
    return (
      target.scope === "GROUP_OPTION" &&
      target.groupId === region.groupId &&
      target.optionKey === region.optionKey
    );
  }

  if (region.kind === "stem") {
    return target.scope === "QUESTION_STEM" && target.questionId === region.questionId;
  }

  if (region.kind === "evidence") {
    return target.scope === "QUESTION_EVIDENCE" && target.questionId === region.questionId;
  }

  if (region.kind === "guidance") {
    return (
      target.scope === "QUESTION_GUIDANCE" &&
      target.groupId === region.groupId &&
      target.lang === region.lang
    );
  }

  if (region.kind === "summary-text-before") {
    return (
      target.scope === "SUMMARY_TEXT_BEFORE" && target.groupId === region.groupId
    );
  }

  if (region.kind === "summary-blank-text-after") {
    return (
      target.scope === "SUMMARY_BLANK_TEXT_AFTER" &&
      target.questionId === region.questionId
    );
  }

  if (region.kind === "analysis") {
    return (
      target.scope === "QUESTION_ANALYSIS" &&
      target.questionId === region.questionId &&
      target.field === region.field
    );
  }

  if (region.kind === "analysis-option-check") {
    return (
      target.scope === "QUESTION_ANALYSIS_OPTION_CHECK" &&
      target.questionId === region.questionId &&
      target.optionKey === region.optionKey &&
      target.field === region.field
    );
  }

  if (region.kind === "analysis-keyword-bridge") {
    return (
      target.scope === "QUESTION_ANALYSIS_KEYWORD_BRIDGE" &&
      target.questionId === region.questionId &&
      target.itemKey === region.itemKey &&
      target.side === region.side
    );
  }

  return (
    target.scope === "ANSWER_OPTION" &&
    target.questionId === region.questionId &&
    target.optionKey === region.optionKey
  );
}

// Batch 4 correction pass: a Manual Lexicon candidate that loses the
// overlap competition below (almost always to a pre-submit highlight/note
// occupying the same span — highlight/note candidates are always pushed
// into `candidates` first, so a stable sort keeps them ahead of a
// same-start Manual Lexicon candidate) is never just discarded. Verified
// live: canonical Review has no separate list/browse surface for Manual
// Lexicon entries — the inline mark is the ONLY discovery path there — so
// silently dropping it would make a genuinely saved entry permanently
// unreachable from Review for as long as the overlap exists, even though
// it's still safely in storage. `overlapped` mirrors PassagePanel's own
// minimal fallback for the identical problem (a small, always-clickable
// badge), reusing its existing .manualLexiconOverlapBadge style — not the
// rest of PassagePanel's Evidence/Teacher-Lexicon priority engine, which
// this deliberately does not import.
type QuestionMarkOverlap = {
  start: number;
  end: number;
  selectionId: string;
};

function computeQuestionRegionDecorations(
  text: string,
  region: QuestionRegionDescriptor,
  annotations: AttemptAnnotation[],
  manualLexiconSelections: QuestionManualLexiconSelection[],
): { accepted: QuestionMarkDecoration[]; overlapped: QuestionMarkOverlap[] } {
  const candidates: QuestionMarkDecoration[] = [];

  for (const annotation of annotations) {
    const target = annotation.questionTarget;

    if (!target) continue;
    if (!doesTargetMatchRegion(target, region)) continue;

    const { startOffset, endOffset } = target;

    if (
      typeof startOffset !== "number" ||
      typeof endOffset !== "number" ||
      startOffset < 0 ||
      endOffset <= startOffset ||
      endOffset > text.length
    ) {
      continue;
    }

    candidates.push({
      kind: "annotation",
      start: startOffset,
      end: endOffset,
      color: annotation.color,
      noteText: annotation.noteText,
      isNote: annotation.type === "NOTE",
      annotationId: annotation.id,
    });
  }

  // Batch 4: Manual Lexicon marks compete in the SAME accept/reject pool as
  // highlight/note marks below, first-accepted-wins — question-side
  // deliberately keeps its existing simpler rule rather than importing
  // PassagePanel's Evidence/Teacher-Lexicon priority-and-split overlap
  // engine (see the Batch 4 audit's Part P).
  for (const selection of manualLexiconSelections) {
    if (!doesTargetMatchRegion(selection.questionTarget, region)) continue;

    const { startOffset, endOffset } = selection.questionTarget;

    if (startOffset < 0 || endOffset <= startOffset || endOffset > text.length) {
      continue;
    }

    candidates.push({
      kind: "manualLexicon",
      start: startOffset,
      end: endOffset,
      selectionId: selection.id,
    });
  }

  candidates.sort((a, b) => a.start - b.start);

  // First-accepted-wins, no split/trim. Question-side annotations skip the
  // overlap-splitting PassagePanel/annotationUtils performs for passage
  // highlights — a deliberate, reported simplification (see Task 09 final
  // report) rather than forcing paragraph-shaped resolution logic onto a
  // region model it was never designed for.
  const accepted: QuestionMarkDecoration[] = [];
  const overlapped: QuestionMarkOverlap[] = [];

  for (const candidate of candidates) {
    const overlaps = accepted.some(
      (existing) => candidate.start < existing.end && candidate.end > existing.start,
    );

    if (!overlaps) {
      accepted.push(candidate);
    } else if (candidate.kind === "manualLexicon") {
      overlapped.push({
        start: candidate.start,
        end: candidate.end,
        selectionId: candidate.selectionId,
      });
    }
    // An overlapped *annotation* candidate is intentionally not tracked —
    // it already has a separate discovery path (the attempt's saved-notes
    // list panel), unlike Manual Lexicon, which has none in Review.
  }

  return { accepted, overlapped };
}

function getAnnotationColorClass(color?: AttemptAnnotation["color"]) {
  if (color === "green") return styles.savedHighlightGreen;
  if (color === "blue") return styles.savedHighlightBlue;
  if (color === "pink") return styles.savedHighlightPink;

  return styles.savedHighlightYellow;
}

function renderOverlapBadge(
  overlap: QuestionMarkOverlap,
  index: number,
  onSelectManualLexiconSelection: NonNullable<
    QuestionManualLexiconRenderContext["onSelectManualLexiconSelection"]
  >,
): React.ReactNode {
  function open(target: HTMLElement) {
    const rect = target.getBoundingClientRect();

    onSelectManualLexiconSelection({
      selectionId: overlap.selectionId,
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

  return (
    <span
      key={`question-manual-lexicon-overlap-${overlap.selectionId}-${index}`}
      className={styles.manualLexiconOverlapBadge}
      role="button"
      tabIndex={0}
      title="Đã lưu vào Từ vựng của tôi — nhấn để xem"
      data-annotation-ui="true"
      onClick={(event) => {
        event.preventDefault();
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

function renderDecoratedText(
  text: string,
  decorations: QuestionMarkDecoration[],
  overlapped: QuestionMarkOverlap[],
  selectedAnnotationId: string | null | undefined,
  onSelectAnnotation: QuestionAnnotationTextProps["onSelectAnnotation"],
  onSelectManualLexiconSelection:
    | QuestionManualLexiconRenderContext["onSelectManualLexiconSelection"]
    | undefined,
): React.ReactNode {
  // Overlap badges render regardless of whether there's any accepted
  // decoration in this region — an entirely-suppressed Manual Lexicon
  // candidate (e.g. a highlight covers its whole span) must still surface
  // a badge even when `decorations` itself is empty.
  if (decorations.length === 0 && overlapped.length === 0) return text;

  const badges =
    onSelectManualLexiconSelection && overlapped.length > 0
      ? overlapped.map((overlap, index) =>
          renderOverlapBadge(overlap, index, onSelectManualLexiconSelection),
        )
      : null;

  if (decorations.length === 0) {
    return (
      <>
        {text}
        {badges}
      </>
    );
  }

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  decorations.forEach((decoration, index) => {
    if (decoration.start > cursor) {
      nodes.push(text.slice(cursor, decoration.start));
    }

    const segText = text.slice(decoration.start, decoration.end);

    if (decoration.kind === "manualLexicon") {
      // Batch 4: reuses the exact same visual mark PassagePanel already
      // uses for passage-side saved vocabulary (.manualLexiconMark) — one
      // consistent "I saved this" visual language regardless of source.
      // Read-only (no onClick handler at all) when
      // onSelectManualLexiconSelection is omitted, matching how
      // onSelectAnnotation being omitted already makes annotation marks
      // read-only below.
      nodes.push(
        <mark
          key={`question-manual-lexicon-${decoration.selectionId}-${index}`}
          className={styles.manualLexiconMark}
          data-manual-lexicon-mark="true"
          title="Đã lưu vào Từ vựng của tôi"
          onClick={
            onSelectManualLexiconSelection
              ? (event) => {
                  // Same preventDefault reasoning as the annotation mark
                  // below — this can sit inside a native <label> (MC/MS
                  // option text) whose default action would otherwise
                  // toggle the answer underneath the click.
                  event.preventDefault();
                  event.stopPropagation();

                  const rect = event.currentTarget.getBoundingClientRect();

                  onSelectManualLexiconSelection({
                    selectionId: decoration.selectionId,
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
              : undefined
          }
        >
          {segText}
        </mark>,
      );

      cursor = decoration.end;
      return;
    }

    const className = [
      styles.savedPassageAnnotation,
      decoration.isNote ? styles.savedNoteHighlight : "",
      getAnnotationColorClass(decoration.color),
      decoration.annotationId === selectedAnnotationId
        ? styles.savedPassageAnnotationSelected
        : "",
    ]
      .filter(Boolean)
      .join(" ");

    nodes.push(
      <mark
        key={`question-annotation-${decoration.annotationId}-${index}`}
        className={className}
        data-passage-annotation="true"
        data-annotation-id={decoration.annotationId}
        title={decoration.isNote ? undefined : "Phần đánh dấu đã lưu"}
        onClick={(event) => {
          if (!onSelectAnnotation) return;

          // preventDefault, not just stopPropagation: this mark may sit
          // inside a native <label> (Multiple Choice / Multiple Selection
          // option text) whose default action forwards the click to the
          // labeled radio/checkbox. Clicking a saved highlight to open its
          // edit controls must never also toggle the answer underneath it.
          event.preventDefault();
          event.stopPropagation();

          const rect = event.currentTarget.getBoundingClientRect();

          onSelectAnnotation({
            annotationId: decoration.annotationId,
            rect: {
              top: rect.top,
              left: rect.left,
              right: rect.right,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
            },
          });
        }}
      >
        {segText}
        {decoration.isNote ? (
          <span className={styles.savedNoteBadge} data-annotation-ui="true">
            Ghi chú
          </span>
        ) : null}
        {decoration.isNote && decoration.noteText ? (
          <span className={styles.savedNoteTooltip} data-annotation-ui="true">
            {decoration.noteText}
          </span>
        ) : null}
      </mark>,
    );

    cursor = decoration.end;
  });

  if (cursor < text.length) {
    nodes.push(text.slice(cursor));
  }

  if (badges) nodes.push(...badges);

  return nodes;
}

export function QuestionAnnotationText({
  as = "span",
  className,
  text,
  region,
  annotations,
  selectedAnnotationId = null,
  onSelectAnnotation,
  languageHelp,
  manualLexicon,
}: QuestionAnnotationTextProps) {
  const { accepted: decorations, overlapped } = computeQuestionRegionDecorations(
    text,
    region,
    annotations,
    manualLexicon?.selections ?? [],
  );

  const regionAttributes: Record<string, string> = {
    "data-question-region": "true",
    "data-question-region-kind": region.kind,
  };

  if (region.kind === "instruction") {
    regionAttributes["data-question-group-id"] = region.groupId;
  } else if (region.kind === "group-option") {
    regionAttributes["data-question-group-id"] = region.groupId;
    regionAttributes["data-question-option-key"] = region.optionKey;
  } else if (region.kind === "guidance") {
    // Batch 7: groupId-keyed, like instruction/group-option above — a
    // guidance instance has no questionId. `lang` is stamped separately so
    // resolveQuestionSelectionTarget (Manual Lexicon) can recover which of
    // the two independently-offset paragraphs (bodyEn/bodyVi) a selection
    // landed in.
    regionAttributes["data-question-group-id"] = region.groupId;
    regionAttributes["data-question-guidance-lang"] = region.lang;
  } else if (region.kind === "summary-text-before") {
    // Batch 9: groupId-keyed, like instruction/group-option/guidance above
    // — this segment has no questionId either.
    regionAttributes["data-question-group-id"] = region.groupId;
  } else if (region.kind === "analysis") {
    regionAttributes["data-question-id"] = String(region.questionId);
    regionAttributes["data-question-analysis-field"] = region.field;
  } else if (region.kind === "analysis-option-check") {
    regionAttributes["data-question-id"] = String(region.questionId);
    regionAttributes["data-question-option-key"] = region.optionKey;
    regionAttributes["data-question-analysis-field"] = region.field;
  } else if (region.kind === "analysis-keyword-bridge") {
    regionAttributes["data-question-id"] = String(region.questionId);
    regionAttributes["data-question-item-key"] = region.itemKey;
    regionAttributes["data-question-bridge-side"] = region.side;
  } else {
    // stem | option | evidence | summary-blank-text-after
    regionAttributes["data-question-id"] = String(region.questionId);

    if (region.kind === "option") {
      regionAttributes["data-question-option-key"] = region.optionKey;
    }
  }

  const Tag = as;

  const languageHelpTarget = languageHelp
    ? getLanguageHelpTargetForRegion(region)
    : null;

  const languageHelpUnit = languageHelpTarget
    ? languageHelp?.unitsByHintId.get(
        getQuestionLanguageHelpHintId(languageHelpTarget),
      )
    : undefined;

  // RD-09: save is only ever meaningful in free (Review) mode — a `paid`
  // unit is Practice, which must never gain a save affordance. Resolved
  // here (not in the render unit) since it needs this exact call's
  // already-resolved `text` — see QuestionLanguageHelpContext's doc
  // comment for why.
  const languageHelpSave =
    languageHelpTarget && languageHelpUnit && !languageHelpUnit.paid && languageHelp?.onToggleSaveUnit
      ? {
          isSaved: languageHelp.isUnitSaved?.(languageHelpTarget, text) ?? false,
          onToggleSave: () =>
            languageHelp.onToggleSaveUnit?.({
              target: languageHelpTarget,
              resolvedText: text,
              meaningVi: languageHelpUnit.meaningVi,
            }),
        }
      : undefined;

  return (
    <Tag className={className} {...regionAttributes}>
      {renderDecoratedText(
        text,
        decorations,
        overlapped,
        selectedAnnotationId,
        onSelectAnnotation,
        manualLexicon?.onSelectManualLexiconSelection,
      )}
      {languageHelpUnit && (
        <QuestionLanguageHelpUnit
          meaningVi={languageHelpUnit.meaningVi}
          paid={languageHelpUnit.paid}
          save={languageHelpSave}
        />
      )}
    </Tag>
  );
}
