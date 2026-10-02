"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * AI-05 — the examiner speaking. Plays the API's neural voice (mp3) and,
 * when that is unavailable or fails, falls back to the browser's own
 * English voice, so the test never stalls on audio.
 *
 * `prefetch` fetches the next line while the learner is still answering,
 * so the examiner replies without a loading pause.
 */
export function useExaminerVoice(useServerVoice: boolean) {
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cache = useRef(new Map<string, Promise<string | null>>());
  const finishRef = useRef<(() => void) | null>(null);

  const load = useCallback(
    (url: string): Promise<string | null> => {
      if (!useServerVoice) return Promise.resolve(null);
      let pending = cache.current.get(url);
      if (!pending) {
        pending = fetch(url, { credentials: "include" })
          .then(async (response) => (response.ok ? URL.createObjectURL(await response.blob()) : null))
          .catch(() => null);
        // A failure is not cached: the next attempt may work.
        pending.then((objectUrl) => {
          if (!objectUrl) cache.current.delete(url);
        });
        cache.current.set(url, pending);
      }
      return pending;
    },
    [useServerVoice],
  );

  const stop = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    finishRef.current?.();
    finishRef.current = null;
  }, []);

  /** Resolves when the line has been said (or was stopped). */
  const say = useCallback(
    async (url: string, text: string): Promise<void> => {
      stop();
      setSpeaking(true);
      try {
        const objectUrl = await load(url);
        if (objectUrl && (await playAudio(objectUrl, audioRef, finishRef))) return;
        await speakWithBrowser(text, finishRef);
      } finally {
        setSpeaking(false);
      }
    },
    [load, stop],
  );

  const prefetch = useCallback((url: string) => void load(url), [load]);

  useEffect(() => {
    const entries = cache.current;
    return () => {
      stop();
      for (const pending of entries.values()) void pending.then((objectUrl) => objectUrl && URL.revokeObjectURL(objectUrl));
    };
  }, [stop]);

  return useMemo(() => ({ speaking, say, prefetch, stop }), [speaking, say, prefetch, stop]);
}

function playAudio(objectUrl: string, audioRef: { current: HTMLAudioElement | null }, finishRef: { current: (() => void) | null }): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = new Audio(objectUrl);
    audioRef.current = audio;
    let settled = false;
    const done = (played: boolean) => {
      if (settled) return;
      settled = true;
      finishRef.current = null;
      resolve(played);
    };
    finishRef.current = () => done(true);
    audio.onended = () => done(true);
    audio.onerror = () => done(false);
    audio.play().catch(() => done(false));
  });
}

function speakWithBrowser(text: string, finishRef: { current: (() => void) | null }): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-GB";
    utterance.rate = 0.95;
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find((voice) => voice.lang === "en-GB") ?? voices.find((voice) => voice.lang.startsWith("en")) ?? null;

    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(safety);
      finishRef.current = null;
      resolve();
    };
    // Some browsers never fire "end" — never let the test hang on it.
    const safety = setTimeout(done, 3_000 + text.length * 90);
    finishRef.current = done;
    utterance.onend = done;
    utterance.onerror = done;
    window.speechSynthesis.speak(utterance);
  });
}
