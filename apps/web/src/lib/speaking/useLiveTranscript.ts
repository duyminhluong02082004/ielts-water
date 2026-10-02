"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";

type RecognitionResultList = ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: RecognitionResultList }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const scope = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null;
}

/**
 * AI-05 — live captions of what the learner is saying, from the browser's
 * own speech recognition (Chrome, Edge, Safari). Optional: where it is
 * missing, nothing breaks — there are simply no live captions, and the
 * examiner waits for the uploaded answer's transcript instead.
 *
 * Captions are a convenience and the examiner's quick read only; the
 * assessment always uses the recording's own (Azure) transcript.
 */
export function useLiveTranscript(onText: (text: string) => void) {
  const recognitionRef = useRef<Recognition | null>(null);
  const finalRef = useRef("");
  const interimRef = useRef("");
  const activeRef = useRef(false);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  const start = useCallback(() => {
    const Recognition = recognitionClass();
    finalRef.current = "";
    interimRef.current = "";
    onTextRef.current("");
    if (!Recognition) return;

    const recognition = new Recognition();
    recognition.lang = "en-GB";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        if (result.isFinal) finalRef.current = `${finalRef.current} ${result[0].transcript}`.trim();
        else interim += result[0].transcript;
      }
      interimRef.current = interim.trim();
      onTextRef.current(`${finalRef.current} ${interimRef.current}`.trim());
    };
    // Recognition ends on its own after a pause; keep it going for the whole answer.
    recognition.onend = () => {
      if (activeRef.current) {
        try {
          recognition.start();
        } catch {
          activeRef.current = false;
        }
      }
    };
    recognition.onerror = () => undefined;
    activeRef.current = true;
    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      activeRef.current = false;
    }
  }, []);

  /** Stops listening and returns everything heard. */
  const stop = useCallback((): string => {
    activeRef.current = false;
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    return `${finalRef.current} ${interimRef.current}`.trim();
  }, []);

  useEffect(
    () => () => {
      activeRef.current = false;
      recognitionRef.current?.abort();
    },
    [],
  );

  return useMemo(() => ({ start, stop }), [start, stop]);
}
