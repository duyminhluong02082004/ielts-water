import styles from "../../../styles/readingExam.module.css";

type MultipleChoiceQuestionProps = {
  id: number;
  text: string;
  options: string[];
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function MultipleChoiceQuestion({
  id,
  text,
  options,
  value,
  disabled = false,
  onChange,
}: MultipleChoiceQuestionProps) {
  return (
    <article id={`question-${id}`} className={styles.questionCard}>
      <div className={styles.questionTop}>
        <div className={styles.questionNumber}>{id}</div>
        <p className={styles.questionText}>{text}</p>
      </div>

      <div className={styles.multipleChoiceList}>
        {options.map((option) => {
          const optionLetter = option.slice(0, 1);

          return (
            <label key={option} className={styles.multipleChoiceOption}>
              <input
                type="radio"
                name={`question-${id}`}
                value={optionLetter}
                checked={value === optionLetter}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
              />

              <span>{option}</span>
            </label>
          );
        })}
      </div>
    </article>
  );
}