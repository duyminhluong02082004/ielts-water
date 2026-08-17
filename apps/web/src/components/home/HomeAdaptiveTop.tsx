"use client";

import { useEffect, useState } from "react";
import { listReadingAttemptDrafts } from "../../storage/reading-exam/attemptDraftStorage";
import {
  buildReadingDraftCard,
  type ReadingDraftCard,
} from "../../lib/reading/draftCardViewModel";
import { ContinueLearningCard } from "./ContinueLearningCard";
import { HomeHero } from "./HomeHero";
import styles from "../../styles/site.module.css";

type AdaptiveTopState =
  | { status: "checking" }
  | { status: "resolved"; card: ReadingDraftCard | null };

// Two learner states only, per the approved milestone: a resumable
// draft shows Continue Learning; anything else (a brand-new learner,
// or a returning learner with history but no active draft) shows
// the same Hero. A separate "history, no draft" detection was cut on
// purpose - looping every lesson for a state that renders no
// different UI is logic with no current learner value.
//
// Draft state lives in localStorage, so it can only be known on the
// client. Defaulting to Hero and swapping to Continue Learning once
// the check resolves would flash two different pieces of real
// content; instead a neutral "checking" placeholder reserves
// roughly the right amount of space until the check resolves,
// exactly once, to whichever of the two real states is correct.
export function HomeAdaptiveTop() {
  const [state, setState] = useState<AdaptiveTopState>({ status: "checking" });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const drafts = listReadingAttemptDrafts();
      const card = drafts.length > 0 ? buildReadingDraftCard(drafts[0]) : null;

      setState({ status: "resolved", card });
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  if (state.status === "checking") {
    return (
      <div className={styles.adaptiveTopPlaceholder} aria-hidden="true" />
    );
  }

  if (state.card) {
    return <ContinueLearningCard card={state.card} />;
  }

  return <HomeHero />;
}
