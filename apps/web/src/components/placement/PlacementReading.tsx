"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PlacementReadingQuestion, PlacementTest } from "../../lib/api/placementClient";
import { countAnswered, formatCountdown, secondsLeft } from "../../lib/placement/placementLabels";
import styles from "./Placement.module.css";

type PlacementReadingProps = {
  part: PlacementTest["reading"];
  answers: Record<string, string>;
  onAnswer: (questionNumber: number, value: string) => void;
  /** `timedOut` is true when the countdown ended rather than the learner pressing the button. */
  onFinish: (timedOut: boolean) => void;
};

/** Part 1: one passage with its questions and a countdown that moves on by itself at 0. */
export function PlacementReading({ part, answers, onAnswer, onFinish }: PlacementReadingProps) {
  // The clock starts when this part appears, and survives re-renders.
  const [deadline] = useState(() => Date.now() + part.timeLimitMinutes * 60_000);
  const [remaining, setRemaining] = useState(part.timeLimitMinutes * 60);
  const [pane, setPane] = useState<"passage" | "questions">("passage");
  const finished = useRef(false);
  const finish = useRef(onFinish);
  useEffect(() => {
    finish.current = onFinish;
  });

  useEffect(() => {
    const tick = () => {
      const left = secondsLeft(deadline, Date.now());
      setRemaining(left);
      if (left === 0 && !finished.current) {
        finished.current = true;
        finish.current(true);
      }
    };
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [deadline]);

  // Consecutive questions that share an instruction sit under one heading.
  const groups = useMemo(() => {
    const result: { instruction: string; hint: string | null; questions: PlacementReadingQuestion[] }[] = [];
    for (const question of part.questions) {
      const last = result[result.length - 1];
      if (last && last.instruction === question.instruction && last.hint === question.answerHint) last.questions.push(question);
      else result.push({ instruction: question.instruction, hint: question.answerHint, questions: [question] });
    }
    return result;
  }, [part.questions]);

  const answered = countAnswered(answers);

  return (
    <div>
      <div className={styles.bar}>
        <div>
          <p className={styles.barTitle}>Phần 1 · Reading</p>
          <p className={styles.barSub}>
            Đã trả lời {answered}/{part.questions.length} câu
          </p>
        </div>
        <span className={`${styles.timer} ${remaining <= 120 ? styles.timerLow : ""}`} role="timer" aria-label="Thời gian còn lại">
          {formatCountdown(remaining)}
        </span>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Bài đọc và câu hỏi">
        <button type="button" role="tab" aria-selected={pane === "passage"} className={`${styles.tab} ${pane === "passage" ? styles.tabActive : ""}`} onClick={() => setPane("passage")}>
          Bài đọc
        </button>
        <button type="button" role="tab" aria-selected={pane === "questions"} className={`${styles.tab} ${pane === "questions" ? styles.tabActive : ""}`} onClick={() => setPane("questions")}>
          Câu hỏi ({answered}/{part.questions.length})
        </button>
      </div>

      <div className={styles.split}>
        <section className={`${styles.pane} ${styles.scroll} ${pane === "passage" ? "" : styles.paneHidden}`} aria-label="Bài đọc">
          <h2 className={styles.passageTitle}>{part.title}</h2>
          {part.paragraphs.map((paragraph) => (
            <p key={paragraph.label} className={styles.paragraph}>
              <span className={styles.paragraphLabel}>Đoạn {paragraph.label}</span>
              {paragraph.text}
            </p>
          ))}
        </section>

        <section className={`${styles.pane} ${styles.scroll} ${pane === "questions" ? "" : styles.paneHidden}`} aria-label="Câu hỏi">
          {groups.map((group) => (
            <div key={group.questions[0].questionNumber}>
              <p className={styles.groupInstruction}>
                Câu {group.questions[0].questionNumber}–{group.questions[group.questions.length - 1].questionNumber}. {group.instruction}
                {group.hint ? ` ${group.hint}` : ""}
              </p>
              {group.questions.map((question) => (
                <ReadingQuestionField key={question.questionNumber} question={question} value={answers[String(question.questionNumber)] ?? ""} onChange={(value) => onAnswer(question.questionNumber, value)} />
              ))}
            </div>
          ))}
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={() => onFinish(false)}>
              Nộp phần Reading và sang phần Listening
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

function ReadingQuestionField({ question, value, onChange }: { question: PlacementReadingQuestion; value: string; onChange: (value: string) => void }) {
  const name = `placement-reading-${question.questionNumber}`;

  if (question.options.length) {
    return (
      <div className={styles.question} role="radiogroup" aria-labelledby={`${name}-text`}>
        <p id={`${name}-text`} className={styles.questionText}>
          <span className={styles.qNumber}>{question.questionNumber}.</span>
          {question.questionText}
        </p>
        <div className={styles.choices}>
          {question.options.map((option) => (
            <label key={option} className={styles.choice}>
              <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} />
              {option}
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.question}>
      <label htmlFor={name} className={styles.questionText}>
        <span className={styles.qNumber}>{question.questionNumber}.</span>
        {question.questionText}
      </label>
      <input id={name} type="text" className={styles.input} value={value} onChange={(event) => onChange(event.target.value)} placeholder="Nhập câu trả lời" autoComplete="off" autoCapitalize="off" spellCheck={false} />
    </div>
  );
}
