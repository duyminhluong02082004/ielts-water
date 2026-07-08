import styles from "../../../styles/readingExam.module.css";

type MultipleSelectionOption = {
  value: string;
  label: string;
};

type MultipleSelectionQuestionProps = {
  title: string;
  instruction: string;
  options: MultipleSelectionOption[];
  selectedValues: string[];
  maxChoices: number;
  questionIds: number[];
  disabled?: boolean;
  onToggle: (value: string) => void;
};

export function MultipleSelectionQuestion({
  title,
  instruction,
  options,
  selectedValues,
  maxChoices,
  questionIds,
  disabled = false,
  onToggle,
}: MultipleSelectionQuestionProps) {
  return (
    <section className={styles.examQuestionBlock}>
      <div className={styles.examSectionHeader}>
        <h3>{title}</h3>
        <p>{instruction}</p>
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
          <label key={option.value} className={styles.checkboxOption}>
            <input
              type="checkbox"
              checked={selectedValues.includes(option.value)}
              disabled={disabled}
              onChange={() => onToggle(option.value)}
            />

            <span>
              <b>{option.value}</b> {option.label}
            </span>
          </label>
        ))}
      </div>
    </section>
  );
}