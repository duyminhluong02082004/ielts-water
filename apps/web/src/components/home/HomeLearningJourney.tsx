"use client";

import type { CSSProperties, ReactNode } from "react";
import styles from "../../styles/site.module.css";
import journey from "./HomeJourney.module.css";
import { journeySteps } from "./home.constants";
import { useRevealOnce } from "./useRevealOnce";

// One small line icon per stage (Lucide's target / lightbulb /
// rotate-ccw), in the node's corner. The number stays the main mark.
const STEP_ICONS: ReactNode[] = [
  <>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1" />
  </>,
  <>
    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
    <path d="M9 18h6" />
    <path d="M10 22h4" />
  </>,
  <>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </>,
];

// Three stages, not six modes — this section explains the product's
// mental model (luyện → hiểu → học lại), not every internal Study/
// Practice/Submit/Review step. Those live deeper in the product,
// where a learner is already committed to a lesson.
//
// It reads as a loop: the line draws 01 → 02 → 03 on first view, then
// a return path leads from Học lại back to Luyện.
export function HomeLearningJourney() {
  const ref = useRevealOnce<HTMLElement>();

  return (
    <section id="hanh-trinh-hoc" ref={ref} className={journey.section}>
      <p className={`${styles.sectionKicker} ${journey.reveal} ${journey.kicker}`}>Cách IELTS Water hoạt động</p>
      <h2 className={`${styles.sectionTitle} ${journey.reveal} ${journey.heading}`}>Một vòng học khép kín</h2>
      <p className={`${journey.lead} ${journey.reveal}`}>Luyện → hiểu lỗi → củng cố → tiến bộ.</p>

      <div className={journey.loop}>
        <ol className={journey.track}>
          {journeySteps.map((step, index) => (
            <li key={step.title} className={journey.step} style={{ "--i": index } as CSSProperties}>
              {index > 0 ? (
                <span className={journey.connector} aria-hidden="true">
                  <span className={journey.connectorFill} />
                </span>
              ) : null}
              <span className={journey.node} aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
                <svg
                  className={journey.nodeIcon}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  focusable="false"
                >
                  {STEP_ICONS[index]}
                </svg>
              </span>
              <span className={journey.text}>
                <span className={journey.title}>
                  <span className="sr-only">Bước {index + 1}: </span>
                  {step.title}
                  <span className={journey.titleArrow} aria-hidden="true">
                    →
                  </span>
                </span>
                <span className={journey.detail}>{step.detail}</span>
              </span>
            </li>
          ))}
        </ol>

        {/* Học lại leads back to Luyện: a return arc on wide screens, a last row on narrow ones. */}
        <div className={journey.returnPath} aria-hidden="true">
          <svg className={journey.returnArc} viewBox="0 0 1000 64" preserveAspectRatio="none" focusable="false">
            <path d="M833 2 C833 44 780 56 700 56 L300 56 C220 56 167 44 167 8" pathLength={1} />
          </svg>
          <svg className={journey.returnHead} viewBox="0 0 12 12" focusable="false">
            <path d="M2 8 6 3l4 5" />
          </svg>
        </div>
        <p className={journey.returnLabel}>
          <span className={journey.returnIcon} aria-hidden="true">
            ↻
          </span>
          Quay lại Luyện
        </p>
      </div>
    </section>
  );
}
