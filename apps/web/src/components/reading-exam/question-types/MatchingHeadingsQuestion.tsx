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

// Conventional lowercase IELTS-style Roman numerals (i, ii, iii, iv, ...) —
// a pure DISPLAY label derived from a heading's position in the list.
// heading.value (the semantic answer used for scoring/correctAnswer) is
// never touched by this; it stays the full heading text.
function toRomanNumeral(value: number): string {
  const numerals: [number, string][] = [
    [1000, "m"],
    [900, "cm"],
    [500, "d"],
    [400, "cd"],
    [100, "c"],
    [90, "xc"],
    [50, "l"],
    [40, "xl"],
    [10, "x"],
    [9, "ix"],
    [5, "v"],
    [4, "iv"],
    [1, "i"],
  ];

  let remaining = value;
  let result = "";

  for (const [amount, symbol] of numerals) {
    while (remaining >= amount) {
      result += symbol;
      remaining -= amount;
    }
  }

  return result;
}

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
        <p className={styles.headingListTitle}>Danh sách Tiêu đề (List of Headings)</p>

        {headings.map((heading, index) => (
          <p key={heading.value} className={styles.headingOptionLine}>
            <b>{toRomanNumeral(index + 1)}</b> {heading.label}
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
              {headings.map((heading, index) => (
                <option key={heading.value} value={heading.value}>
                  {toRomanNumeral(index + 1)}
                </option>
              ))}
            </select>

            <span className={styles.examQuestionText}>
              {item.paragraph.replace(/^Paragraph\s+(\d+)/i, "Đoạn $1")}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}