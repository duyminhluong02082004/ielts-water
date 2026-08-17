"use client";

import { useState } from "react";
import type { ReadingQuestionType } from "../../types/reading.types";
import { getQuestionTypeGuidance } from "../../lib/reading/questionTypeGuidance";
import styles from "../../styles/readingExam.module.css";

type QuestionTypeGuidanceDisclosureProps = {
  questionType: ReadingQuestionType;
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
export function QuestionTypeGuidanceDisclosure({
  questionType,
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
          <p className={styles.questionTypeGuidancePanelVi}>{guidance.bodyVi}</p>
          <p className={styles.questionTypeGuidancePanelEn}>{guidance.bodyEn}</p>
        </div>
      )}
    </div>
  );
}
