"use client";

import { useEffect, useState } from "react";
import { listReadingAttemptDrafts } from "../../storage/reading-exam/attemptDraftStorage";
import {
  buildReadingDraftCard,
  type ReadingDraftCard,
} from "../../lib/reading/draftCardViewModel";
import styles from "../../styles/site.module.css";

type StripState =
  | { status: "checking" }
  | { status: "resolved"; card: ReadingDraftCard | null };

// The Hero is always present (Visual Iteration 2) - this component
// only ever adds to the page, never replaces anything, so there's no
// "wrong content flashing then replaced" risk. While the client-only
// draft check resolves it renders nothing rather than guessing.
//
// Two renderings of the same data, toggled purely by CSS media query
// (see .continueStrip/.continueRail in site.module.css) rather than a
// JS viewport check: an in-flow strip above the Hero by default, and
// - only past a wide-desktop breakpoint with genuine unused side
// space to use - a persistent fixed rail in the gutter that stays
// visible while scrolling. Dismissing the rail is session-only local
// state; not worth persisting across reloads for something this
// small.
export function HomeContinueLearningStrip() {
  const [state, setState] = useState<StripState>({ status: "checking" });
  const [isRailDismissed, setIsRailDismissed] = useState(false);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const drafts = listReadingAttemptDrafts();
      const card = drafts.length > 0 ? buildReadingDraftCard(drafts[0]) : null;

      setState({ status: "resolved", card });
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  if (state.status !== "resolved" || !state.card) {
    return null;
  }

  const { card } = state;

  return (
    <>
      <div className={styles.continueStrip}>
        <span className={styles.continueStripIcon} aria-hidden="true">
          ↻
        </span>

        <span className={styles.continueStripText}>
          <strong>{card.title}</strong>
          <span className={styles.continueStripMeta}>
            {card.modeLabel} · {card.answeredCount} câu đã trả lời
          </span>
        </span>

        <a href={card.continueHref} className={styles.continueStripCta}>
          Tiếp tục →
        </a>
      </div>

      {!isRailDismissed && (
        <aside className={styles.continueRail} aria-label="Tiếp tục học">
          <button
            type="button"
            className={styles.continueRailDismiss}
            onClick={() => setIsRailDismissed(true)}
            aria-label="Ẩn gợi ý tiếp tục học"
          >
            ✕
          </button>

          <p className={styles.continueRailLabel}>Tiếp tục học</p>
          <p className={styles.continueRailTitle}>{card.title}</p>
          <p className={styles.continueRailMeta}>
            {card.modeLabel} · {card.answeredCount} câu đã trả lời
          </p>

          <a href={card.continueHref} className={styles.continueRailCta}>
            Tiếp tục →
          </a>
        </aside>
      )}
    </>
  );
}
