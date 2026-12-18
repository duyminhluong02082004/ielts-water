"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** Minimal Web Speech API typings (not part of the TS DOM lib). */
interface SpeechAlternativeLike {
  transcript: string;
}
interface SpeechResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechAlternativeLike;
}
interface SpeechResultListLike {
  length: number;
  [index: number]: SpeechResultLike;
}
interface SpeechResultEventLike {
  results: SpeechResultListLike;
}
interface SpeechErrorEventLike {
  error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEventLike) => void) | null;
  onerror: ((event: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export type SpeechLang = "vi-VN" | "en-US";
const LANG_KEY = "ielts-water.tutor.voiceLang";

function getCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function subscribeNever(): () => void {
  return () => {};
}

/** Appends recognised text to what the learner had already typed, separated by one space. */
export function mergeTranscript(base: string, finalText: string, interimText = ""): string {
  const spoken = `${finalText} ${interimText}`.replace(/\s+/g, " ").trim();
  const head = base.replace(/\s+$/, "");
  if (!spoken) return base;
  return head ? `${head} ${spoken}` : spoken;
}

export function speechErrorMessage(code: string): string | null {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Trình duyệt chưa cho phép dùng micro. Hãy bật quyền micro cho trang này.";
    case "no-speech":
      return "Chưa nghe thấy gì, thử nói lại nhé.";
    case "network":
      return "Không kết nối được dịch vụ nhận giọng nói.";
    case "aborted":
      return null;
    default:
      return "Không nhận được giọng nói. Bạn thử lại nhé.";
  }
}

/**
 * Speech-to-text for a text field. Never sends anything: it only reports the
 * merged text through `onText` so the learner can review before sending.
 */
export function useSpeechInput(onText: (text: string) => void) {
  const supported = useSyncExternalStore(subscribeNever, () => getCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<SpeechLang>("vi-VN");
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  });

  useEffect(() => {
    try {
      // Read the persisted language after hydration (SSR renders the default).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (window.localStorage.getItem(LANG_KEY) === "en-US") setLang("en-US");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = useCallback(
    (base: string) => {
      const Ctor = getCtor();
      if (!Ctor || recRef.current) return;
      setError(null);
      const rec = new Ctor();
      rec.lang = lang;
      rec.continuous = false;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let finalText = "";
        let interimText = "";
        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) finalText += ` ${text}`;
          else interimText += ` ${text}`;
        }
        onTextRef.current(mergeTranscript(base, finalText, interimText));
      };
      rec.onerror = (event) => setError(speechErrorMessage(event.error));
      rec.onend = () => {
        recRef.current = null;
        setListening(false);
      };
      recRef.current = rec;
      try {
        rec.start();
        setListening(true);
      } catch {
        recRef.current = null;
        setError("Không nhận được giọng nói. Bạn thử lại nhé.");
      }
    },
    [lang],
  );

  const toggleLang = useCallback(() => {
    setError(null);
    setLang((current) => {
      const next: SpeechLang = current === "vi-VN" ? "en-US" : "vi-VN";
      try {
        window.localStorage.setItem(LANG_KEY, next);
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  const clearError = useCallback(() => setError(null), []);

  useEffect(
    () => () => {
      const rec = recRef.current;
      if (rec) {
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        rec.abort();
        recRef.current = null;
      }
    },
    [],
  );

  return { supported, listening, error, lang, start, stop, toggleLang, clearError };
}
