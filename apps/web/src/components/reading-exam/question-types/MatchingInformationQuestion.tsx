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

type MatchingInformationItem = {
  id: number;
  text: string;
};

// A shared column-letter option, e.g. { value: "A", label: "Paragraph A" }
// or { value: "A", label: "are unable to fly." } — same shape as
// ReadingQuestionGroup.options (QuestionGroupOption). Kept as a local
// structural type rather than importing that one to avoid this leaf
// component depending on reading.types.ts for a two-field shape it
// already receives split apart (paragraphLetters) elsewhere in this file.
type MatchingOptionWithLabel = {
  value: string;
  label: string;
};

type MatchingInformationQuestionProps = {
  title: string;
  instruction: string;
  groupId: string;
  paragraphLetters: string[];
  items: MatchingInformationItem[];
  answers: Record<number, string>;
  disabled?: boolean;
  onAnswerChange: (questionId: number, value: string) => void;
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;
  // Present only for question types whose column letters stand for real,
  // learner-readable prose (Matching Features' feature groups, Matching
  // Sentence Endings' candidate endings) rather than a bare paragraph
  // reference (Matching Information's "Paragraph A" is redundant with the
  // letter itself and never sets this). The caller (QuestionGroupRenderer,
  // which already switches on group.questionType) decides whether to pass
  // it — this component stays type-agnostic and simply renders whatever
  // it's given, or nothing at all when omitted.
  candidateOptions?: MatchingOptionWithLabel[];
  candidateListTitle?: string;
  languageHelp?: QuestionLanguageHelpContext;
  manualLexicon?: QuestionManualLexiconRenderContext;
};

export function MatchingInformationQuestion({
  title,
  instruction,
  groupId,
  paragraphLetters,
  items,
  answers,
  disabled = false,
  onAnswerChange,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  candidateOptions,
  candidateListTitle,
  languageHelp,
  manualLexicon,
}: MatchingInformationQuestionProps) {
  return (
    <section className={styles.examQuestionBlock}>
      <div className={styles.matchingInfoTitleBar}>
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

      {candidateOptions && candidateOptions.length > 0 && (
        <div className={styles.headingList}>
          <p className={styles.headingListTitle}>
            {candidateListTitle ?? "Options"}
          </p>

          {candidateOptions.map((option) => (
            <p key={option.value} className={styles.headingOptionLine}>
              <b>{option.value}.</b>{" "}
              <QuestionAnnotationText
                text={option.label}
                region={{ kind: "group-option", groupId, optionKey: option.value }}
                annotations={annotations}
                selectedAnnotationId={selectedAnnotationId}
                onSelectAnnotation={onSelectAnnotation}
                languageHelp={languageHelp}
                manualLexicon={manualLexicon}
              />
            </p>
          ))}
        </div>
      )}

      <div className={styles.matchingInfoTableWrap}>
        <table className={styles.matchingInfoTable}>
          <thead>
            <tr>
              <th></th>
              <th></th>
              {paragraphLetters.map((letter) => (
                <th key={letter}>{letter}</th>
              ))}
            </tr>
          </thead>

          <tbody>
            {items.map((item) => (
              <tr key={item.id} id={`question-${item.id}`}>
                <td className={styles.matchingInfoNumber}>{item.id}.</td>
                <td className={styles.matchingInfoText}>
                  <QuestionAnnotationText
                    text={item.text}
                    region={{ kind: "stem", questionId: item.id }}
                    annotations={annotations}
                    selectedAnnotationId={selectedAnnotationId}
                    onSelectAnnotation={onSelectAnnotation}
                    languageHelp={languageHelp}
                    manualLexicon={manualLexicon}
                  />
                </td>

                {paragraphLetters.map((letter) => (
                  <td key={letter} className={styles.matchingInfoCell}>
                    <button
                      type="button"
                      disabled={disabled}
                      className={
                        answers[item.id] === letter
                          ? `${styles.matchingInfoChoice} ${styles.matchingInfoChoiceSelected}`
                          : styles.matchingInfoChoice
                      }
                      onClick={() => onAnswerChange(item.id, letter)}
                      aria-label={`Question ${item.id}, Paragraph ${letter}`}
                    >
                      ✓
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}