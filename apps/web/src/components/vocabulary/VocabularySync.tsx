"use client";

import { useEffect } from "react";
import { useAccount } from "../auth/AccountProvider";
import { syncVocabulary } from "../../lib/vocabulary/sync/vocabularySync";

const SYNC_EVERY_MS = 5 * 60 * 1000;

/**
 * VOC-04 (V5-08) — keeps the signed-in learner's saved words in step with
 * their account: on sign-in, when the tab comes back into view, and every
 * few minutes while it is visible. Renders nothing.
 */
export function VocabularySync() {
  const { state } = useAccount();
  const userId = state.status === "signed-in" ? state.account.id : null;

  useEffect(() => {
    if (!userId) return;
    const run = () => {
      if (document.visibilityState === "visible") void syncVocabulary(userId);
    };
    run();
    const timer = window.setInterval(run, SYNC_EVERY_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [userId]);

  return null;
}
