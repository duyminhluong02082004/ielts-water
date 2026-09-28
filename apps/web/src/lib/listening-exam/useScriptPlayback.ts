"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ListeningScriptLine } from "../../types/listening.types";

export type ScriptPlaybackStatus = "idle" | "playing" | "paused" | "finished" | "unsupported";

export const PLAYBACK_RATES = [0.85, 1, 1.15] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];
const DEFAULT_PLAYBACK_RATE: PlaybackRate = 1;

/**
 * The whole "audio" pipeline for Listening: the script is plain data
 * (ListeningScriptLine[]), and audio is synthesised live in the learner's
 * own browser via the Web Speech API — no TTS vendor, no API key, no audio
 * file to generate or host. `window.speechSynthesis` is undefined during
 * server render and in a browser without support, so every method guards
 * for that and reports "unsupported" rather than throwing.
 *
 * Still not a general-purpose audio player: no seek within a line, no
 * background/queued playback across tabs. What it does support: playing
 * the whole script, pause/resume, a slower/faster rate, replaying a single
 * line on its own (for the post-submit transcript, so a learner can hear
 * just the sentence they got wrong again), and a running count of full
 * plays (an honest "you listened N times" — not a gate, just information).
 */
export function useScriptPlayback(script: readonly ListeningScriptLine[]) {
  // Starts "idle" on both server and first client render on purpose — the
  // real answer to "does this browser support speechSynthesis" does not
  // exist during server render, so guessing anything else here would make
  // the server-rendered HTML disagree with the client's first paint (a
  // hydration mismatch). The effect below corrects it immediately after
  // mount, which is the one legitimate case for calling setState from an
  // effect: synchronising React state with a genuinely external capability
  // that cannot be known any earlier.
  const [status, setStatus] = useState<ScriptPlaybackStatus>("idle");
  const [currentLineIndex, setCurrentLineIndex] = useState(-1);
  const [rate, setRateState] = useState<PlaybackRate>(DEFAULT_PLAYBACK_RATE);
  const [playCount, setPlayCount] = useState(0);
  const [replayingLineIndex, setReplayingLineIndex] = useState<number | null>(null);
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  // playFromStart reads the rate through a ref rather than depending on
  // `rate` directly, so changing the rate mid-session never has to rebuild
  // (and re-attach) the whole utterance queue — only the next playFromStart
  // call picks it up.
  const rateRef = useRef<PlaybackRate>(DEFAULT_PLAYBACK_RATE);

  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      // See the comment on `status` above: a one-time browser-capability
      // check that cannot run during server render, not state derivable at
      // render time.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus("unsupported");
    }
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const setRate = useCallback((next: PlaybackRate) => {
    rateRef.current = next;
    setRateState(next);
  }, []);

  const playFromStart = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setStatus("unsupported");
      return;
    }

    window.speechSynthesis.cancel();
    setReplayingLineIndex(null);

    const utterances = script.map((line, index) => {
      const utterance = new SpeechSynthesisUtterance(line.text);
      // IELTS Listening is UK-flavoured by convention; en-GB if the browser
      // has it, otherwise it silently falls back to whatever default voice
      // is available rather than failing.
      utterance.lang = "en-GB";
      utterance.rate = rateRef.current;
      utterance.onstart = () => setCurrentLineIndex(index);
      return utterance;
    });

    const lastUtterance = utterances[utterances.length - 1];
    if (lastUtterance) {
      lastUtterance.onend = () => {
        setStatus("finished");
        setCurrentLineIndex(-1);
      };
    }

    utterancesRef.current = utterances;
    utterances.forEach((utterance) => window.speechSynthesis.speak(utterance));
    setStatus("playing");
    setPlayCount((count) => count + 1);
  }, [script]);

  const pause = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.pause();
    setStatus("paused");
  }, []);

  const resume = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.resume();
    setStatus("playing");
  }, []);

  const stop = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    setStatus("idle");
    setCurrentLineIndex(-1);
    setReplayingLineIndex(null);
  }, []);

  /**
   * Speaks exactly one line, independent of the full-script queue above —
   * used by the post-submit transcript so a learner can re-hear one
   * sentence without restarting the whole recording. Cancels whatever else
   * is speaking first, same as playFromStart, so the two never overlap.
   */
  const playLine = useCallback(
    (index: number) => {
      const line = script[index];
      if (typeof window === "undefined" || !window.speechSynthesis || !line) {
        setStatus("unsupported");
        return;
      }

      window.speechSynthesis.cancel();
      setStatus("idle");
      setCurrentLineIndex(-1);

      const utterance = new SpeechSynthesisUtterance(line.text);
      utterance.lang = "en-GB";
      utterance.rate = rateRef.current;
      utterance.onstart = () => setReplayingLineIndex(index);
      utterance.onend = () => setReplayingLineIndex(null);
      utterance.onerror = () => setReplayingLineIndex(null);

      window.speechSynthesis.speak(utterance);
    },
    [script],
  );

  return {
    status,
    currentLineIndex,
    rate,
    setRate,
    playCount,
    replayingLineIndex,
    playFromStart,
    playLine,
    pause,
    resume,
    stop,
  };
}
