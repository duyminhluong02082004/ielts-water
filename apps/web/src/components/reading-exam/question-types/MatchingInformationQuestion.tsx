import styles from "../../../styles/readingExam.module.css";

type MatchingInformationItem = {
  id: number;
  text: string;
};

type MatchingInformationQuestionProps = {
  title: string;
  instruction: string;
  paragraphLetters: string[];
  items: MatchingInformationItem[];
  answers: Record<number, string>;
  disabled?: boolean;
  onAnswerChange: (questionId: number, value: string) => void;
};

export function MatchingInformationQuestion({
  title,
  instruction,
  paragraphLetters,
  items,
  answers,
  disabled = false,
  onAnswerChange,
}: MatchingInformationQuestionProps) {
  return (
    <section className={styles.examQuestionBlock}>
      <div className={styles.matchingInfoTitleBar}>
        <h3>{title}</h3>
        <p>{instruction}</p>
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
                <td className={styles.matchingInfoText}>{item.text}</td>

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