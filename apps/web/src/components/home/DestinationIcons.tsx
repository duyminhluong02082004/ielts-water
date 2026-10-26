import type { ReactNode } from "react";
import styles from "./DestinationCard.module.css";

/**
 * The Homepage destination icons — the header's line style (Lucide-like,
 * 24px grid, round caps), drawn in parts so each part can move on hover:
 * the book's pages open, sound waves leave the headphones, the pen draws
 * its line, the chart line draws itself. Motion lives in
 * DestinationCard.module.css; these only name the parts. Decorative — the
 * card's own label names the destination.
 */

type IconId = "reading" | "listening" | "writing" | "speaking" | "vocabulary" | "progress" | "community" | "arena";

const ICONS: Record<IconId, ReactNode> = {
  reading: (
    <>
      <path className={styles.partPageLeft} d="M12 7a4 4 0 0 0-4-4H3a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h6a3 3 0 0 1 3 3" />
      <path className={styles.partPageRight} d="M12 7a4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3" />
      <path d="M12 7v14" />
    </>
  ),
  listening: (
    <>
      <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
      <path className={styles.partWave} d="M10.5 15.5a2 2 0 0 1 0 3" />
      <path className={`${styles.partWave} ${styles.partWaveLate}`} d="M13.5 14a4.5 4.5 0 0 1 0 6" />
    </>
  ),
  writing: (
    <>
      <path className={styles.partStroke} d="M12 20h9" pathLength={1} />
      <path className={styles.partPen} d="M16.4 3.6a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </>
  ),
  speaking: (
    <>
      <path className={styles.partMic} d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <path d="M12 19v3" />
    </>
  ),
  vocabulary: (
    <text x="12" y="16.5" textAnchor="middle" fontSize="11" fontWeight="800" fill="currentColor" stroke="none" letterSpacing="-0.4">
      abc
    </text>
  ),
  community: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  arena: (
    <>
      <path d="M14.5 17.5 3 6V3h3l11.5 11.5" />
      <path d="m13 19 6-6" />
      <path d="m16 16 4 4" />
      <path d="m19 21 2-2" />
      <path d="M14.5 6.5 18 3h3v3l-3.5 3.5" />
      <path d="m5 14 4 4" />
      <path d="m7 17-3 3" />
      <path d="m3 19 2 2" />
    </>
  ),
  progress: (
    <>
      <path d="M3 3v16a2 2 0 0 0 2 2h16" />
      <path className={styles.partChart} d="m7 15 3-3 4 4 6-7" pathLength={1} />
      <path className={styles.partChartHead} d="M16.5 9H20v3.5" />
    </>
  ),
};

export function DestinationIcon({ id, fallback }: { id: string; fallback: string }) {
  const icon = ICONS[id as IconId];
  // An unknown destination keeps its emoji from destinations.constants.ts.
  if (!icon) return <span className={styles.emoji}>{fallback}</span>;
  return (
    <svg
      className={styles.svg}
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[id as IconId]}
    </svg>
  );
}
