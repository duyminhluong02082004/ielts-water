import styles from "../../../styles/readingExam.module.css";
import type { AttemptAnnotation } from "../../../types/learning.types";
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

type TFNGQuestionProps = {
  id: number;
  // The question's real, canonical id (distinct from `id` above, which is
  // the display questionNumber) — needed to target a QUESTION_STEM
  // annotation at exactly this question.
  questionId: number;
  text: string;
  value: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;
  languageHelp?: QuestionLanguageHelpContext;
  manualLexicon?: QuestionManualLexiconRenderContext;
};

export function TFNGQuestion({
  id,
  questionId,
  text,
  value,
  options,
  disabled = false,
  onChange,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  languageHelp,
  manualLexicon,
}: TFNGQuestionProps) {
  return (
    <div className={styles.examLineQuestion}>
      <span className={styles.examQuestionNumber}>{id}</span>

      <select
        className={styles.examSelect}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value=""></option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>

      <QuestionAnnotationText
        className={styles.examQuestionText}
        text={text}
        region={{ kind: "stem", questionId }}
        annotations={annotations}
        selectedAnnotationId={selectedAnnotationId}
        onSelectAnnotation={onSelectAnnotation}
        languageHelp={languageHelp}
        manualLexicon={manualLexicon}
      />
    </div>
  );
}