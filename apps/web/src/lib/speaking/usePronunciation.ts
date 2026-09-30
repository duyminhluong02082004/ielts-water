"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getPronunciation,
  retryPronunciation,
  type PronunciationAssessment,
} from "../api/speakingClient";

const POLL_MS = 2000;
// Assessment of a 2-minute answer takes well under a minute; stop asking
// after this so a stuck job does not poll forever.
const GIVE_UP_AFTER_MS = 5 * 60_000;

export type PronunciationState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; assessment: PronunciationAssessment; timedOut: boolean };

/**
 * The assessment of one recording. Polls while it is pending/processing —
 * the recording is saved immediately, the feedback arrives a few seconds later.
 */
export function usePronunciation(recordingId: string) {
  const [state, setState] = useState<PronunciationState>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const startedAt = Date.now();

    const poll = async () => {
      const result = await getPronunciation(recordingId);
      if (cancelled) return;
      if (!result.ok) {
        setState({ kind: "error" });
        return;
      }
      const inFlight = result.data.status === "pending" || result.data.status === "processing";
      const timedOut = inFlight && Date.now() - startedAt > GIVE_UP_AFTER_MS;
      setState({ kind: "ready", assessment: result.data, timedOut });
      if (inFlight && !timedOut) timer = setTimeout(() => void poll(), POLL_MS);
    };

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [recordingId, nonce]);

  const retry = useCallback(async () => {
    setState({ kind: "loading" });
    await retryPronunciation(recordingId);
    setNonce((value) => value + 1);
  }, [recordingId]);

  return { state, retry };
}
