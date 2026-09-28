"use client";

import { useRef, useState } from "react";

import { Switch } from "./Switch";
import styles from "../../styles/readingExam.module.css";

type PassageLayerControlProps = {
  icon: string;
  label: string;
  isOn: boolean;
  onToggle: () => void;
  switchAriaLabel: string;
  switchTitle?: string;
  disabled?: boolean;
  /** Omit to render no ⓘ affordance at all (e.g. Marks doesn't have one). */
  infoText?: string;
};

const TOOLTIP_ESTIMATED_WIDTH = 240;
const TOOLTIP_ESTIMATED_HEIGHT = 90;
const TOOLTIP_VIEWPORT_MARGIN = 12;
const TOOLTIP_GAP = 8;

/** Same clamp-and-flip idea as lib/reading-exam/popoverPlacement.ts's
 * computePopoverPlacement, but purpose-built for this much smaller ⓘ
 * tooltip rather than shared with the 300×300 selection popovers — this
 * control can sit anywhere in a toolbar that scrolls/wraps, including hard
 * against the right edge, where the old position:absolute (anchored to the
 * button, fixed left:0/width:240px) both clipped against ancestor overflow
 * and ran off the right edge of the viewport. position:fixed here escapes
 * any ancestor overflow/clipping entirely — coordinates come straight from
 * the button's own viewport-relative getBoundingClientRect(). */
function computeTooltipPosition(anchorRect: DOMRect) {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  let left = anchorRect.left;

  if (left + TOOLTIP_ESTIMATED_WIDTH + TOOLTIP_VIEWPORT_MARGIN > viewportWidth) {
    // Flip: right-align the tooltip to the button instead of left-aligning it.
    left = anchorRect.right - TOOLTIP_ESTIMATED_WIDTH;
  }

  left = Math.max(
    TOOLTIP_VIEWPORT_MARGIN,
    Math.min(left, viewportWidth - TOOLTIP_ESTIMATED_WIDTH - TOOLTIP_VIEWPORT_MARGIN),
  );

  let top = anchorRect.bottom + TOOLTIP_GAP;

  if (top + TOOLTIP_ESTIMATED_HEIGHT + TOOLTIP_VIEWPORT_MARGIN > viewportHeight) {
    top = anchorRect.top - TOOLTIP_ESTIMATED_HEIGHT - TOOLTIP_GAP;
  }

  return { top, left };
}

/**
 * One row: icon + label + Switch (+ optional ⓘ). Marks (learner Highlight/
 * Note visibility) and My Lexicon (learner Manual Lexicon visibility +
 * capture) are both learner-controlled passage layers and are rendered
 * with this same component so they read as one adjacent, compact pair
 * rather than two differently-shaped controls.
 */
export function PassageLayerControl({
  icon,
  label,
  isOn,
  onToggle,
  switchAriaLabel,
  switchTitle,
  disabled = false,
  infoText,
}: PassageLayerControlProps) {
  const [tooltipPosition, setTooltipPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const infoButtonRef = useRef<HTMLButtonElement | null>(null);

  function toggleInfo() {
    if (tooltipPosition) {
      setTooltipPosition(null);
      return;
    }

    const rect = infoButtonRef.current?.getBoundingClientRect();

    if (rect) setTooltipPosition(computeTooltipPosition(rect));
  }

  return (
    <div
      className={`${styles.passageLayerControl} ${
        disabled ? styles.passageLayerControlDisabled : ""
      }`}
    >
      <span className={styles.passageLayerControlLabel}>
        <span aria-hidden>{icon}</span>
        {label}
      </span>

      <Switch
        isOn={isOn}
        onToggle={onToggle}
        ariaLabel={switchAriaLabel}
        title={switchTitle}
        disabled={disabled}
      />

      {infoText ? (
        <>
          <button
            ref={infoButtonRef}
            type="button"
            className={styles.vocabCaptureInfoButton}
            onClick={toggleInfo}
            onBlur={() => setTooltipPosition(null)}
            aria-label={`${label} dùng để làm gì?`}
            aria-expanded={Boolean(tooltipPosition)}
          >
            ⓘ
          </button>

          {tooltipPosition ? (
            <p
              className={styles.vocabCaptureInfoTooltip}
              role="status"
              style={{ top: tooltipPosition.top, left: tooltipPosition.left }}
            >
              {infoText}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
