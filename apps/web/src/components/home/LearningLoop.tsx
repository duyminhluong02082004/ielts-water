"use client";

import type { CSSProperties, ReactNode } from "react";
import loop from "./LearningLoop.module.css";
import { useRevealOnce } from "./useRevealOnce";

// One small line icon per stage (Lucide's target / lightbulb /
// rotate-ccw), in the node's corner — the same line style as the header
// and the skill cards. The number stays the main mark.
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

export type LearningLoopStep = {
  /** A short stage name shown above the title, e.g. "Luyện". */
  label?: string;
  title: string;
  detail: string;
};

/**
 * Luyện → Hiểu → Học lại, drawn as a loop: three nodes on one axis joined
 * by a line that draws itself on first view, and a return path from the
 * last step back to the first. Used by the Hero's three steps and by
 * "Một vòng học khép kín"; only the words differ.
 */
export function LearningLoop({
  steps,
  returnLabel,
  pace = "relaxed",
  className = "",
}: {
  steps: LearningLoopStep[];
  returnLabel: string;
  /** "brisk" runs the entrance faster — for a loop near the top of the page. */
  pace?: "relaxed" | "brisk";
  className?: string;
}) {
  const ref = useRevealOnce<HTMLDivElement>();

  return (
    <div ref={ref} className={`${loop.loop} ${pace === "brisk" ? loop.brisk : ""} ${className}`}>
      <ol className={loop.track}>
        {steps.map((step, index) => (
          <li key={step.title} className={loop.step} style={{ "--i": index } as CSSProperties}>
            {index > 0 ? (
              <span className={loop.connector} aria-hidden="true">
                <span className={loop.connectorFill} />
              </span>
            ) : null}
            <span className={loop.node} aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
              {STEP_ICONS[index] ? (
                <svg
                  className={loop.nodeIcon}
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
              ) : null}
            </span>
            <span className={loop.text}>
              {step.label ? <span className={loop.stepLabel}>{step.label}</span> : null}
              <span className={loop.title}>
                <span className="sr-only">Bước {index + 1}: </span>
                {step.title}
                <span className={loop.titleArrow} aria-hidden="true">
                  →
                </span>
              </span>
              <span className={loop.detail}>{step.detail}</span>
            </span>
          </li>
        ))}
      </ol>

      {/* The last step leads back to the first: a return arc on wide screens, a last row on narrow ones. */}
      <div className={loop.returnPath} aria-hidden="true">
        <svg className={loop.returnArc} viewBox="0 0 1000 64" preserveAspectRatio="none" focusable="false">
          <path d="M833 2 C833 44 780 56 700 56 L300 56 C220 56 167 44 167 8" pathLength={1} />
        </svg>
        <svg className={loop.returnHead} viewBox="0 0 12 12" focusable="false">
          <path d="M2 8 6 3l4 5" />
        </svg>
      </div>
      <p className={loop.returnLabel}>
        <span className={loop.returnIcon} aria-hidden="true">
          ↻
        </span>
        {returnLabel}
      </p>
    </div>
  );
}
