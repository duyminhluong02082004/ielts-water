import styles from "../../../styles/readingExam.module.css";
import type { AttemptAnnotation } from "../../../types/learning.types";
import { isGenuineClick } from "../../../lib/reading-exam/selectionGuards";
import {
  QuestionAnnotationText,
  type QuestionLanguageHelpContext,
  type QuestionManualLexiconRenderContext,
} from "../QuestionAnnotationText";
import { QuestionLanguageHelpBundleTrigger } from "../QuestionLanguageHelpBundleTrigger";
import { getQuestionPoolId } from "../../../lib/reading/questionLanguageHelp";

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

type MultipleChoiceQuestionProps = {
  id: number;
  // The question's real, canonical id (distinct from `id` above, which is
  // the display questionNumber) — needed to target stem/option annotations
  // at exactly this question.
  questionId: number;
  text: string;
  options: string[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;
  languageHelp?: QuestionLanguageHelpContext;
  manualLexicon?: QuestionManualLexiconRenderContext;
};

export function MultipleChoiceQuestion({
  id,
  questionId,
  text,
  options,
  value,
  disabled = false,
  onChange,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  languageHelp,
  manualLexicon,
}: MultipleChoiceQuestionProps) {
  // Question Language Help (V1) — Multiple Choice's bundle is per
  // QUESTION (this stem + this question's own options), not per group:
  // each MC question owns its own option set, unlike Matching Headings/
  // Multiple Selection's shared group pool.
  const bundle = languageHelp?.bundlesByPoolId?.get(getQuestionPoolId(questionId));

  return (
    <article id={`question-${id}`} className={styles.questionCard}>
      <div className={styles.questionTop}>
        <div className={styles.questionNumber}>{id}</div>
        <QuestionAnnotationText
          as="p"
          className={styles.questionText}
          text={text}
          region={{ kind: "stem", questionId }}
          annotations={annotations}
          selectedAnnotationId={selectedAnnotationId}
          onSelectAnnotation={onSelectAnnotation}
          languageHelp={languageHelp}
          manualLexicon={manualLexicon}
        />
      </div>

      <div className={styles.multipleChoiceList}>
        {options.map((option) => {
          const optionLetter = option.slice(0, 1);

          return (
            <label
              key={option}
              className={styles.multipleChoiceOption}
              onClick={(event) => {
                // A drag that selected text (to highlight/note it, or just
                // to copy it) must never fall through to the label's
                // native default action of forwarding the click to the
                // radio it wraps — that would silently answer the
                // question the learner was only trying to select text in.
                // A genuine click (no active selection) is unaffected.
                if (!isGenuineClick()) {
                  event.preventDefault();
                }
              }}
            >
              <input
                type="radio"
                name={`question-${id}`}
                value={optionLetter}
                checked={value === optionLetter}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
              />

              <QuestionAnnotationText
                text={option}
                region={{ kind: "option", questionId, optionKey: optionLetter }}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={onSelectAnnotation}
                languageHelp={languageHelp}
                manualLexicon={manualLexicon}
              />
            </label>
          );
        })}
      </div>

      {bundle && <QuestionLanguageHelpBundleTrigger {...bundle} />}
    </article>
  );
}