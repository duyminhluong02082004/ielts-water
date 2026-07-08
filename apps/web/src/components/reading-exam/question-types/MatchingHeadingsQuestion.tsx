import styles from "../../../styles/readingExam.module.css";

type HeadingOption = {
  value: string;
  label: string;
};

type MatchingHeadingItem = {
  id: number;
  paragraph: string;
};

type MatchingHeadingsQuestionProps = {
  title: string;
  instruction: string;
  headings: HeadingOption[];
  items: MatchingHeadingItem[];
  answers: Record<number, string>;
  disabled?: boolean;
  onAnswerChange: (questionId: number, value: string) => void;
};

export function MatchingHeadingsQuestion({
  title,
  instruction,
  headings,
  items,
  answers,
  disabled = false,
  onAnswerChange,
}: MatchingHeadingsQuestionProps) {
  return (
    <section className={styles.examQuestionBlock}>
      <div className={styles.examSectionHeader}>
        <h3>{title}</h3>
        <p>{instruction}</p>
      </div>

      <div className={styles.headingList}>
        <p className={styles.headingListTitle}>List of Headings</p>

        {headings.map((heading) => (
          <p key={heading.value} className={styles.headingOptionLine}>
            <b>{heading.value}</b> {heading.label}
          </p>
        ))}
      </div>

      <div className={styles.matchingRows}>
        {items.map((item) => (
          <div
            key={item.id}
            id={`question-${item.id}`}
            className={styles.matchingRow}
          >
            <span className={styles.examQuestionNumber}>{item.id}</span>

            <select
              className={styles.smallSelect}
              value={answers[item.id] ?? ""}
              disabled={disabled}
              onChange={(event) => onAnswerChange(item.id, event.target.value)}
            >
              <option value=""></option>
              {headings.map((heading) => (
                <option key={heading.value} value={heading.value}>
                  {heading.value}
                </option>
              ))}
            </select>

            <span className={styles.examQuestionText}>{item.paragraph}</span>
          </div>
        ))}
      </div>
    </section>
  );
}