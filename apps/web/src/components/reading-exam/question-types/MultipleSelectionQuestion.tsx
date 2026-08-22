import styles from "../../../styles/readingExam.module.css";
import type { AttemptAnnotation } from "../../../types/learning.types";
import { isGenuineClick } from "../../../lib/reading-exam/selectionGuards";
import {
  QuestionAnnotationText,
  type QuestionLanguageHelpContext,
  type QuestionManualLexiconRenderContext,
} from "../QuestionAnnotationText";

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

type MultipleSelectionOption = {
  value: string;
  label: string;
};

type MultipleSelectionQuestionProps = {
  title: string;
  instruction: string;
  groupId: string;
  options: MultipleSelectionOption[];
  selectedValues: string[];
  maxChoices: number;
  questionIds: number[];
  disabled?: boolean;
  onToggle: (value: string) => void;
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;
  languageHelp?: QuestionLanguageHelpContext;
  manualLexicon?: QuestionManualLexiconRenderContext;
};

export function MultipleSelectionQuestion({
  title,
  instruction,
  groupId,
  options,
  selectedValues,
  maxChoices,
  questionIds,
  disabled = false,
  onToggle,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  languageHelp,
  manualLexicon,
}: MultipleSelectionQuestionProps) {
  return (
    <section className={styles.examQuestionBlock}>
      <div className={styles.examSectionHeader}>
        <h3>{title}</h3>
        <QuestionAnnotationText
          as="p"
          text={instruction}
          region={{ kind: "instruction", groupId }}
          annotations={annotations}
          selectedAnnotationId={selectedAnnotationId}
          onSelectAnnotation={onSelectAnnotation}
          languageHelp={languageHelp}
          manualLexicon={manualLexicon}
        />
      </div>

      <p className={styles.examEmphasis}>
        Choose <b>{maxChoices}</b> letters.
      </p>

      <div className={styles.multiAnswerAnchors}>
        {questionIds.map((questionId) => (
          <span key={questionId} id={`question-${questionId}`}>
            {questionId}
          </span>
        ))}
      </div>

      <div className={styles.checkboxList}>
        {options.map((option) => (
          <label
            key={option.value}
            className={styles.checkboxOption}
            onClick={(event) => {
              // Same drag-select-must-not-toggle-the-answer guard as
              // Multiple Choice — see MultipleChoiceQuestion.tsx. This
              // option's prose is now annotation-targetable as a
              // GROUP_OPTION (owned by the group, since one option can
              // satisfy any of several questionIds — see
              // QuestionAnnotationTarget's doc comment), so a drag-select
              // here is an expected, not just theoretical, gesture.
              if (!isGenuineClick()) {
                event.preventDefault();
              }
            }}
          >
            <input
              type="checkbox"
              checked={selectedValues.includes(option.value)}
              disabled={disabled}
              onChange={() => onToggle(option.value)}
            />

            <span>
              <b>{option.value}</b>{" "}
              <QuestionAnnotationText
                text={option.label}
                region={{ kind: "group-option", groupId, optionKey: option.value }}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={onSelectAnnotation}
                languageHelp={languageHelp}
                manualLexicon={manualLexicon}
              />
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}