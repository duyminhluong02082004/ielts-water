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
export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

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

export interface RecognitionSession {
  /** Ask the engine to finish; a final result may still be delivered. */
  stop(): void;
  /** Drop everything: no further text/error callbacks are delivered. */
  cancel(): void;
}

/** Wires one recognition run to callbacks. Exported so the wiring can be tested with a fake engine. */
export function createRecognitionSession(
  Ctor: SpeechRecognitionCtor,
  opts: {
    lang: string;
    base: string;
    onText: (text: string) => void;
    onError: (message: string | null) => void;
    onEnd: () => void;
  },
): RecognitionSession {
  const rec = new Ctor();
  let dead = false;
  rec.lang = opts.lang;
  rec.continuous = false;
  rec.interimResults = true;
  rec.onresult = (event) => {
    if (dead) return;
    let finalText = "";
    let interimText = "";
    for (let i = 0; i < event.results.length; i += 1) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? "";
      if (result.isFinal) finalText += ` ${text}`;
      else interimText += ` ${text}`;
    }
    opts.onText(mergeTranscript(opts.base, finalText, interimText));
  };
  rec.onerror = (event) => {
    if (!dead) opts.onError(speechErrorMessage(event.error));
  };
  rec.onend = () => {
    if (dead) return;
    dead = true;
    opts.onEnd();
  };
  rec.start();
  return {
    stop: () => rec.stop(),
    cancel: () => {
      dead = true;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.abort();
    },
  };
}

const langListeners = new Set<() => void>();
function subscribeLang(listener: () => void): () => void {
  langListeners.add(listener);
  return () => {
    langListeners.delete(listener);
  };
}
function readLang(): SpeechLang {
  try {
    return window.localStorage.getItem(LANG_KEY) === "en-US" ? "en-US" : "vi-VN";
  } catch {
    return "vi-VN";
  }
}

/**
 * Speech-to-text for a text field. Never sends anything: it only reports the
 * merged text through `onText` so the learner can review before sending.
 */
export function useSpeechInput(onText: (text: string) => void) {
  const supported = useSyncExternalStore(subscribeNever, () => getCtor() !== null, () => false);
  const lang = useSyncExternalStore(subscribeLang, readLang, () => "vi-VN" as SpeechLang);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sessionRef = useRef<RecognitionSession | null>(null);
  const onTextRef = useRef(onText);

  useEffect(() => {
    onTextRef.current = onText;
  });

  /** User tapped the mic to finish: keep what was recognised. */
  const stop = useCallback(() => {
    sessionRef.current?.stop();
  }, []);

  /** Discard the session (send, close, new chat, unmount): late results are ignored. */
  const cancel = useCallback(() => {
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    session.cancel();
    setListening(false);
  }, []);

  const start = useCallback(
    (base: string) => {
      const Ctor = getCtor();
      if (!Ctor || sessionRef.current) return;
      setError(null);
      try {
        sessionRef.current = createRecognitionSession(Ctor, {
          lang,
          base,
          onText: (text) => onTextRef.current(text),
          onError: setError,
          onEnd: () => {
            sessionRef.current = null;
            setListening(false);
          },
        });
        setListening(true);
      } catch {
        sessionRef.current = null;
        setError("Không nhận được giọng nói. Bạn thử lại nhé.");
      }
    },
    [lang],
  );

  const toggleLang = useCallback(() => {
    setError(null);
    try {
      window.localStorage.setItem(LANG_KEY, readLang() === "vi-VN" ? "en-US" : "vi-VN");
    } catch {
      /* storage unavailable */
    }
    langListeners.forEach((listener) => listener());
  }, []);

  const clearError = useCallback(() => setError(null), []);

  useEffect(() => cancel, [cancel]);

  return { supported, listening, error, lang, start, stop, cancel, toggleLang, clearError };
}
