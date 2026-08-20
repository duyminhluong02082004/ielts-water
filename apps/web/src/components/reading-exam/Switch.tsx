"use client";

import styles from "../../styles/readingExam.module.css";

type SwitchProps = {
  isOn: boolean;
  onToggle: () => void;
  ariaLabel: string;
  title?: string;
  disabled?: boolean;
};

/**
 * A real slide switch — track + movable thumb, not a button whose label
 * flips between OFF/ON. Shared by every post-submit passage-layer control
 * (Marks, My Lexicon) so they read as one consistent control family
 * instead of visually competing pill buttons.
 */
export function Switch({
  isOn,
  onToggle,
  ariaLabel,
  title,
  disabled = false,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      onClick={onToggle}
      className={`${styles.switchTrack} ${isOn ? styles.switchTrackOn : ""}`}
    >
      <span className={styles.switchThumb} />
    </button>
  );
}
