"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Part 2's preparation minute. When it runs out — or the learner skips it —
 * `onFinished` runs from the timer callback itself, which is where Part 2
 * switches straight into speaking.
 */
export function usePreparationCountdown(onFinished: () => void) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onFinishedRef = useRef(onFinished);
  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  const clear = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const start = useCallback(
    (seconds: number) => {
      clear();
      const endsAt = Date.now() + seconds * 1000;
      setRemaining(seconds);
      timerRef.current = setInterval(() => {
        const left = Math.max(0, (endsAt - Date.now()) / 1000);
        setRemaining(left);
        if (left <= 0) {
          clear();
          setRemaining(null);
          onFinishedRef.current();
        }
      }, 250);
    },
    [clear],
  );

  const skip = useCallback(() => {
    clear();
    setRemaining(null);
    onFinishedRef.current();
  }, [clear]);

  useEffect(() => clear, [clear]);

  return { remaining, start, skip };
}
