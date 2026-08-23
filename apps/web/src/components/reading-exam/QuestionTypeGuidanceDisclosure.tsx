"use client";

import { useState } from "react";
import type { ReadingQuestionType } from "../../types/reading.types";
import type { AttemptAnnotation } from "../../types/learning.types";
import { getQuestionTypeGuidance } from "../../lib/reading/questionTypeGuidance";
import {
  QuestionAnnotationText,
  type QuestionManualLexiconRenderContext,
} from "./QuestionAnnotationText";
import styles from "../../styles/readingExam.module.css";

type QuestionAnnotationSelectionPayload = {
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

type QuestionTypeGuidanceDisclosureProps = {
  questionType: ReadingQuestionType;
  // Batch 7: the guidance CONTENT is sourced globally by questionType (one
  // constant reused by every lesson — see getQuestionTypeGuidance), but the
  // rendered, selectable INSTANCE belongs to this one group's disclosure
  // widget, so Manual Lexicon identity is groupId, not questionType — see
  // QUESTION_GUIDANCE's doc comment in types/learning.types.ts for why two
  // groups of the same question type must never collide on one occurrence.
  groupId: string;
  // Full attempt annotation list, passed through uniformly like every other
  // QuestionAnnotationText call site — harmless even though nothing can
  // currently create a QUESTION_GUIDANCE highlight/note annotation (Task
  // 09's SelectionToolbar doesn't recognize this region), since
  // doesTargetMatchRegion simply never matches for it.
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;
  // Batch 7: saved question-side Manual Lexicon marks. Omit entirely (as
  // every Practice/Exam call site already does — see
  // QuestionGroupRenderer.tsx) to render no Manual Lexicon affordance here,
  // same convention every other question region already follows.
  manualLexicon?: QuestionManualLexiconRenderContext;
};

// Question-Type Guidance (Task 09, Layer 1). A free, always-uncosted
// disclosure — no reveal/afford/confirm state, unlike Practice Assist
// Credits hints (Paragraph Gist / Sentence Help / Teacher Lexicon). Local
// open/closed state only; nothing here is persisted, because there is
// nothing learner-specific to persist — the content is identical for every
// learner and every attempt of this question type. Mode gating (hidden in
// pre-submit Strict Exam, free everywhere else) is the caller's
// responsibility — see QuestionGroupRenderer's showQuestionTypeGuidance
// prop, not this component.
//
// Batch 7: this disclosure/reveal state and the free-guidance economy
// exemption above are completely untouched by adding Manual Lexicon
// capture below — the two <QuestionAnnotationText> calls only ever wrap
// already-computed guidance.bodyEn/bodyVi strings for selection/marking;
// neither reads nor writes anything Practice Assist Credits related, and
// this file still imports nothing from practiceAssistEconomy.
export function QuestionTypeGuidanceDisclosure({
  questionType,
  groupId,
  annotations,
  selectedAnnotationId = null,
  onSelectAnnotation,
  manualLexicon,
}: QuestionTypeGuidanceDisclosureProps) {
  const [isOpen, setIsOpen] = useState(false);
  const guidance = getQuestionTypeGuidance(questionType);

  // Graceful degrade: a canonical type with no authored entry simply shows
  // no affordance, rather than an empty/broken disclosure.
  if (!guidance) return null;

  return (
    <div className={styles.questionTypeGuidance}>
      <button
        type="button"
        className={styles.questionTypeGuidanceTrigger}
        onClick={() => setIsOpen((current) => !current)}
        aria-expanded={isOpen}
      >
        {isOpen ? "▲ How to answer this" : "💡 How to answer this"}
      </button>

      {isOpen && (
        <div className={styles.questionTypeGuidancePanel}>
          <QuestionAnnotationText
            as="p"
            className={styles.questionTypeGuidancePanelVi}
            text={guidance.bodyVi}
            region={{ kind: "guidance", groupId, lang: "vi" }}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            manualLexicon={manualLexicon}
          />
          <QuestionAnnotationText
            as="p"
            className={styles.questionTypeGuidancePanelEn}
            text={guidance.bodyEn}
            region={{ kind: "guidance", groupId, lang: "en" }}
            annotations={annotations}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={onSelectAnnotation}
            manualLexicon={manualLexicon}
          />
        </div>
      )}
    </div>
  );
}
