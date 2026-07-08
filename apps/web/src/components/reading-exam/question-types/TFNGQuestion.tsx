import styles from "../../../styles/readingExam.module.css";

type TFNGQuestionProps = {
  id: number;
  text: string;
  value: string;
  options: string[];
  disabled?: boolean;
  onChange: (value: string) => void;
};

export function TFNGQuestion({
  id,
  text,
  value,
  options,
  disabled = false,
  onChange,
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

      <span className={styles.examQuestionText}>{text}</span>
    </div>
  );
}