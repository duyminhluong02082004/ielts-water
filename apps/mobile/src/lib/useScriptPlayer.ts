import * as Speech from "expo-speech";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScriptLine } from "./listening";

/**
 * MOB-05 — a section's recording, made from its script with the device's
 * own voice (the website does the same with the browser's). Lines are read
 * one after another; "pause" stops at the line being read and "play" resumes
 * from it (Android cannot pause speech mid-line). playLine reads one line,
 * for the transcript after marking.
 */
export function useScriptPlayer(lines: ScriptLine[]) {
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [finished, setFinished] = useState(false);
  // Whether the recording has been started at all (so a pause on line 1 reads as paused).
  const [started, setStarted] = useState(false);
  // Bumped on every stop/start, so a callback from an older run does nothing.
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current += 1;
    void Speech.stop();
    setPlaying(false);
  }, []);

  useEffect(() => stop, [stop]);

  const speakFrom = useCallback(
    (index: number, single = false) => {
      run.current += 1;
      const token = run.current;
      void Speech.stop();
      const next = (at: number) => {
        if (token !== run.current) return;
        if (at >= lines.length || (single && at > index)) {
          setPlaying(false);
          if (!single) setFinished(true);
          return;
        }
        setCurrent(at);
        Speech.speak(lines[at].text, {
          language: "en-GB",
          rate: 0.95,
          onDone: () => next(at + 1),
          onStopped: () => undefined,
          onError: () => next(at + 1),
        });
      };
      setPlaying(true);
      setFinished(false);
      if (!single) setStarted(true);
      next(index);
    },
    [lines],
  );

  return {
    playing,
    started,
    current,
    finished,
    play: () => speakFrom(finished ? 0 : current),
    pause: stop,
    restart: () => speakFrom(0),
    playLine: (index: number) => speakFrom(index, true),
    stop,
    /** Rest at a line without playing (a resumed exam carries on from where it was). */
    seek: (index: number) => {
      setCurrent(Math.max(0, Math.min(index, Math.max(0, lines.length - 1))));
      setStarted(true);
      setFinished(false);
    },
  };
}
