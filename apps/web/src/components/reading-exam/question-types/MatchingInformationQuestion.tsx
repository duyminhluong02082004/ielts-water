import styles from "../../../styles/readingExam.module.css";
import type { AttemptAnnotation } from "../../../types/learning.types";
import { QuestionAnnotationText } from "../QuestionAnnotationText";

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
        />
      </div>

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