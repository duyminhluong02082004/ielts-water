"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import steps from "./HomeSteps.module.css";
import { useRevealOnce } from "./useRevealOnce";

// Each step shows itself happening, in a tiny mock of the product: a
// TRUE/FALSE/NOT GIVEN answer marked wrong, the evidence sentence lighting
// up with the paraphrase that decides it, the hard word going into the
// Vocab Pack. Illustrations only — no lesson data behind them.
function PracticeDemo() {
  return (
    <div className={steps.demo} aria-hidden="true">
      <div className={steps.demoHead}>
        <span>Câu 7 · TRUE / FALSE / NOT GIVEN</span>
        <span className={steps.timer}>18:42</span>
      </div>
      <p className={steps.statement}>The city&apos;s population grew rapidly after 1990.</p>
      <div className={steps.options}>
        <span className={steps.option}>TRUE</span>
        <span className={`${steps.option} ${steps.optionRight}`}>
          FALSE <span className={steps.mark}>✓</span>
        </span>
        <span className={`${steps.option} ${steps.optionWrong}`}>
          NOT GIVEN <span className={steps.mark}>✗</span>
        </span>
      </div>
      <p className={steps.result}>
        Bạn chọn <strong>NOT GIVEN</strong> · Đáp án: <strong>FALSE</strong>
      </p>
    </div>
  );
}

function UnderstandDemo() {
  return (
    <div className={steps.demo} aria-hidden="true">
      <div className={steps.demoHead}>
        <span>Evidence · Đoạn 2</span>
      </div>
      <p className={steps.passage}>
        After 1990, as factories closed, the population <span className={steps.evidence}>declined steadily</span> for two decades.
      </p>
      <div className={steps.paraphrase}>
        <span className={steps.phrase}>grew rapidly</span>
        <span className={steps.notEqual}>≠</span>
        <span className={steps.phrase}>declined steadily</span>
        <span className={steps.verdict}>→ FALSE</span>
      </div>
    </div>
  );
}

function ReviewDemo() {
  return (
    <div className={steps.demo} aria-hidden="true">
      <div className={steps.demoHead}>
        <span>Vocab Pack</span>
        <span className={steps.count}>
          <span className={steps.countOld}>12</span>
          <span className={steps.countNew}>13</span> từ
        </span>
      </div>
      <div className={steps.word}>
        <span>
          <strong>rapid</strong> <em>adj</em> · nhanh chóng
        </span>
        <span className={steps.saved}>✓</span>
      </div>
      <div className={`${steps.word} ${steps.wordNew}`}>
        <span>
          <strong>decline</strong> <em>v</em> · suy giảm
        </span>
        <span className={steps.saveButton}>
          <span className={steps.saveAdd}>+ Lưu</span>
          <span className={steps.saveDone}>✓ Đã lưu</span>
        </span>
      </div>
    </div>
  );
}

const STEPS: { label: string; title: string; detail: string; demo: () => ReactNode }[] = [
  {
    label: "Luyện",
    title: "Luyện như một bài thi",
    detail: "Làm bài đúng format, đúng thời gian và đúng áp lực của phòng thi thật.",
    demo: PracticeDemo,
  },
  {
    label: "Hiểu",
    title: "Hiểu vì sao mình sai",
    detail: "Evidence, lời giải và phần ngôn ngữ khó được giải thích ngay tại câu bạn làm sai.",
    demo: UnderstandDemo,
  },
  {
    label: "Học lại",
    title: "Học lại phần còn yếu",
    detail: "Giữ lại từ vựng và kiến thức quan trọng để lần luyện tiếp theo tốt hơn.",
    demo: ReviewDemo,
  },
];

// Three learner-value pillars, not a feature list — the answer to "why
// IELTS Water and not a plain answer-checking site," right after the Hero.
// Each demo plays once when the row scrolls into view, and again when the
// learner points at its card.
export function HomeValueProposition() {
  const ref = useRevealOnce<HTMLOListElement>();

  return (
    <ol ref={ref} className={steps.steps}>
      {STEPS.map((step, index) => (
        <StepCard key={step.title} index={index} {...step} />
      ))}
    </ol>
  );
}

function StepCard({ index, label, title, detail, demo: Demo }: (typeof STEPS)[number] & { index: number }) {
  // Remounting the demo restarts its animations; not more than once per run.
  const [run, setRun] = useState(0);
  const lastRun = useRef(0);
  const replay = () => {
    const now = Date.now();
    if (now - lastRun.current < 2_500) return;
    lastRun.current = now;
    setRun((value) => value + 1);
  };

  return (
    <li className={steps.card} style={{ "--i": index } as CSSProperties} onPointerEnter={replay}>
      <div key={run} className={steps.demoFrame}>
        <Demo />
      </div>
      <p className={steps.label}>
        <span className={steps.number}>{String(index + 1).padStart(2, "0")}</span>
        {label}
      </p>
      <h3 className={steps.title}>{title}</h3>
      <p className={steps.detail}>{detail}</p>
    </li>
  );
}
