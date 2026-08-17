import type React from "react";
import type { AttemptAnnotation } from "../../types/learning.types";
import type { QuestionLanguageHelpTarget } from "../../types/reading.types";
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
  | { kind: "option"; questionId: number; optionKey: string };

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
export type QuestionLanguageHelpContext = {
  unitsByHintId: Map<string, QuestionLanguageHelpRenderUnit>;
  bundlesByPoolId?: Map<string, QuestionLanguageHelpBundleRenderState>;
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
};

// group instructions are deliberately excluded from Language Help
// (locked scope, section 7) — printed task instructions stay covered by
// the free "How to answer this" layer only.
function getLanguageHelpTargetForRegion(
  region: QuestionRegionDescriptor,
): QuestionLanguageHelpTarget | null {
  if (region.kind === "instruction") return null;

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

type QuestionMarkDecoration = {
  start: number;
  end: number;
  color?: AttemptAnnotation["color"];
  noteText?: string;
  isNote: boolean;
  annotationId: string;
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

  return (
    target.scope === "ANSWER_OPTION" &&
    target.questionId === region.questionId &&
    target.optionKey === region.optionKey
  );
}

function computeQuestionRegionDecorations(
  text: string,
  region: QuestionRegionDescriptor,
  annotations: AttemptAnnotation[],
): QuestionMarkDecoration[] {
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
      start: startOffset,
      end: endOffset,
      color: annotation.color,
      noteText: annotation.noteText,
      isNote: annotation.type === "NOTE",
      annotationId: annotation.id,
    });
  }

  candidates.sort((a, b) => a.start - b.start);

  // First-accepted-wins, no split/trim. Question-side annotations skip the
  // overlap-splitting PassagePanel/annotationUtils performs for passage
  // highlights — a deliberate, reported simplification (see Task 09 final
  // report) rather than forcing paragraph-shaped resolution logic onto a
  // region model it was never designed for.
  const accepted: QuestionMarkDecoration[] = [];

  for (const candidate of candidates) {
    const overlaps = accepted.some(
      (existing) => candidate.start < existing.end && candidate.end > existing.start,
    );

    if (!overlaps) accepted.push(candidate);
  }

  return accepted;
}

function getAnnotationColorClass(color?: AttemptAnnotation["color"]) {
  if (color === "green") return styles.savedHighlightGreen;
  if (color === "blue") return styles.savedHighlightBlue;
  if (color === "pink") return styles.savedHighlightPink;

  return styles.savedHighlightYellow;
}

function renderDecoratedText(
  text: string,
  decorations: QuestionMarkDecoration[],
  selectedAnnotationId: string | null | undefined,
  onSelectAnnotation: QuestionAnnotationTextProps["onSelectAnnotation"],
): React.ReactNode {
  if (decorations.length === 0) return text;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;

  decorations.forEach((decoration, index) => {
    if (decoration.start > cursor) {
      nodes.push(text.slice(cursor, decoration.start));
    }

    const segText = text.slice(decoration.start, decoration.end);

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
        title={decoration.isNote ? undefined : "Saved highlight"}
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
            Note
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
}: QuestionAnnotationTextProps) {
  const decorations = computeQuestionRegionDecorations(text, region, annotations);

  const regionAttributes: Record<string, string> = {
    "data-question-region": "true",
    "data-question-region-kind": region.kind,
  };

  if (region.kind === "instruction") {
    regionAttributes["data-question-group-id"] = region.groupId;
  } else if (region.kind === "group-option") {
    regionAttributes["data-question-group-id"] = region.groupId;
    regionAttributes["data-question-option-key"] = region.optionKey;
  } else {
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

  return (
    <Tag className={className} {...regionAttributes}>
      {renderDecoratedText(text, decorations, selectedAnnotationId, onSelectAnnotation)}
      {languageHelpUnit && (
        <QuestionLanguageHelpUnit
          meaningVi={languageHelpUnit.meaningVi}
          paid={languageHelpUnit.paid}
        />
      )}
    </Tag>
  );
}
