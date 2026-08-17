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

// The Hero is always present now (owner reversal of Visual Iteration
// 1's Hero-OR-Continue-Learning model) — this component only adds a
// compact, optional strip above it when a resumable draft exists.
// Because it's additive rather than a replacement, there is no
// "wrong content flashing then replaced by different content" risk
// anymore: while the client-only draft check resolves, this renders
// nothing (not a reserved placeholder) rather than guessing, and the
// strip either never appears (the common case - no draft) or appears
// once, above an already-correct Hero.
export function HomeContinueLearningStrip() {
  const [state, setState] = useState<StripState>({ status: "checking" });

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
  );
}
