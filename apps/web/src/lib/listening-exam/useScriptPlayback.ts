"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ListeningScriptLine } from "../../types/listening.types";

export type ScriptPlaybackStatus = "idle" | "playing" | "paused" | "finished" | "unsupported";

/**
 * The whole "audio" pipeline for this first Listening pass: the script is
 * plain data (ListeningScriptLine[]), and audio is synthesised live in the
 * learner's own browser via the Web Speech API — no TTS vendor, no API key,
 * no audio file to generate or host. `window.speechSynthesis` is undefined
 * during server render and in a browser without support, so every method
 * guards for that and reports "unsupported" rather than throwing.
 *
 * Deliberately not a general-purpose audio player: no seek, no speed
 * control, no per-line replay yet. Enough to prove script -> spoken audio
 * -> question UI works end to end; a real player is a later, separate task
 * once this pipeline has more than one lesson leaning on it.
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
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([]);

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

  const playFromStart = useCallback(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setStatus("unsupported");
      return;
    }

    window.speechSynthesis.cancel();

    const utterances = script.map((line, index) => {
      const utterance = new SpeechSynthesisUtterance(line.text);
      // IELTS Listening is UK-flavoured by convention; en-GB if the browser
      // has it, otherwise it silently falls back to whatever default voice
      // is available rather than failing.
      utterance.lang = "en-GB";
      utterance.rate = 0.95;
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
  }, []);

  return { status, currentLineIndex, playFromStart, pause, resume, stop };
}
