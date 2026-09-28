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
  groupId: string;
  headings: HeadingOption[];
  items: MatchingHeadingItem[];
  answers: Record<number, string>;
  disabled?: boolean;
  onAnswerChange: (questionId: number, value: string) => void;
  annotations: AttemptAnnotation[];
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (payload: QuestionAnnotationSelectionPayload) => void;
  languageHelp?: QuestionLanguageHelpContext;
  manualLexicon?: QuestionManualLexiconRenderContext;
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
  groupId,
  headings,
  items,
  answers,
  disabled = false,
  onAnswerChange,
  annotations,
  selectedAnnotationId,
  onSelectAnnotation,
  languageHelp,
  manualLexicon,
}: MatchingHeadingsQuestionProps) {
  return (
    <section className={styles.examQuestionBlock}>
      <div className={styles.examSectionHeader}>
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

      <div className={styles.headingList}>
        <p className={styles.headingListTitle}>Danh sách tiêu đề</p>

        {headings.map((heading, index) => (
          <p key={heading.value} className={styles.headingOptionLine}>
            <b>{toRomanNumeral(index + 1)}</b>{" "}
            <QuestionAnnotationText
              text={heading.label}
              region={{ kind: "group-option", groupId, optionKey: heading.value }}
              annotations={annotations}
              selectedAnnotationId={selectedAnnotationId}
              onSelectAnnotation={onSelectAnnotation}
              languageHelp={languageHelp}
              manualLexicon={manualLexicon}
            />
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

            <QuestionAnnotationText
              className={styles.examQuestionText}
              text={item.paragraph}
              region={{ kind: "stem", questionId: item.id }}
              annotations={annotations}
              selectedAnnotationId={selectedAnnotationId}
              onSelectAnnotation={onSelectAnnotation}
              languageHelp={languageHelp}
              manualLexicon={manualLexicon}
            />
          </div>
        ))}
      </div>
    </section>
  );
}