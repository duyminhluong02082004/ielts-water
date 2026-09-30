"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export type RecorderStatus = "idle" | "requesting" | "recording" | "stopped" | "denied" | "error";

export type RecorderError = "no_microphone" | "microphone_busy" | "not_supported" | "too_short" | "recording_failed";

function toRecorderError(name: string | undefined): RecorderError {
  switch (name) {
    case "NotFoundError":
    case "OverconstrainedError":
      return "no_microphone";
    case "NotReadableError":
    case "AbortError":
      return "microphone_busy";
    case "NotSupportedError":
    case "TypeError":
      return "not_supported";
    default:
      return "recording_failed";
  }
}

export type Recording = {
  blob: Blob;
  url: string;
  durationMs: number;
  mimeType: string;
  startedAt: string;
  completedAt: string;
};

export const MIN_RECORDING_MS = 1_000;

// Most-preferred first. Chrome/Edge/Firefox record Opus in WebM or Ogg;
// Safari only records MP4/AAC. The server accepts exactly these three.
const PREFERRED_MIME_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

function detectSupport(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

const noopSubscribe = () => () => {};

function pickMimeType(): string | undefined {
  return PREFERRED_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Microphone capture for one answer at a time. Only capture lives here —
 * uploading is the caller's job, so a failed upload never loses the take:
 * the blob stays in `recording` until the caller resets.
 *
 * Stops on its own at `maxDurationMs`, discards a take shorter than a
 * second, and always releases the microphone (on stop, on reset, on
 * unmount) so the browser's "recording" indicator never lingers.
 */
export function useAudioRecorder({
  maxDurationMs,
  onRecorded,
}: {
  maxDurationMs: number;
  // Called from the recorder's own stop event with the finished take — how a
  // caller saves automatically without watching `status` in an effect.
  onRecorded?: (recording: Recording) => void;
}) {
  const onRecordedRef = useRef(onRecorded);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
  }, [onRecorded]);

  // Support is a browser capability, unknowable during server render: the
  // server snapshot says "supported" so the markup matches, and the client
  // snapshot corrects it on hydration without an effect.
  const isSupported = useSyncExternalStore(noopSubscribe, detectSupport, () => true);

  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [error, setError] = useState<RecorderError | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [recording, setRecording] = useState<Recording | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const urlRef = useRef<string | null>(null);

  const releaseMicrophone = useCallback(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const revokeUrl = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }, []);

  const start = useCallback(async () => {
    if (!detectSupport()) return;

    revokeUrl();
    setRecording(null);
    setError(null);
    setElapsedMs(0);
    setStatus("requesting");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (cause: unknown) {
      const name = (cause as { name?: string }).name;
      if (name === "NotAllowedError" || name === "SecurityError") {
        setStatus("denied");
      } else {
        setError(toRecorderError(name));
        setStatus("error");
      }
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];

    let recorder: MediaRecorder;
    try {
      const mimeType = pickMimeType();
      recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    } catch {
      releaseMicrophone();
      setError("recording_failed");
      setStatus("error");
      return;
    }

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => {
      releaseMicrophone();
      setError("recording_failed");
      setStatus("error");
    };
    recorder.onstop = () => {
      const completedAt = Date.now();
      const durationMs = completedAt - startedAtRef.current;
      releaseMicrophone();

      if (durationMs < MIN_RECORDING_MS || chunksRef.current.length === 0) {
        setError("too_short");
        setStatus("error");
        return;
      }

      const mimeType = recorder.mimeType || chunksRef.current[0].type || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      const finished: Recording = {
        blob,
        url,
        durationMs,
        mimeType,
        startedAt: new Date(startedAtRef.current).toISOString(),
        completedAt: new Date(completedAt).toISOString(),
      };
      setRecording(finished);
      setElapsedMs(durationMs);
      setStatus("stopped");
      onRecordedRef.current?.(finished);
    };

    recorderRef.current = recorder;
    startedAtRef.current = Date.now();
    recorder.start(250);
    setStatus("recording");

    tickRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAtRef.current;
      setElapsedMs(elapsed);
      if (elapsed >= maxDurationMs && recorder.state === "recording") recorder.stop();
    }, 200);
  }, [maxDurationMs, releaseMicrophone, revokeUrl]);

  const reset = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    releaseMicrophone();
    revokeUrl();
    setRecording(null);
    setError(null);
    setElapsedMs(0);
    setStatus("idle");
  }, [releaseMicrophone, revokeUrl]);

  // Leaving mid-answer would silently throw the take away — ask first.
  useEffect(() => {
    if (status !== "recording") return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
      releaseMicrophone();
      revokeUrl();
    };
  }, [releaseMicrophone, revokeUrl]);

  return { isSupported, status, error, elapsedMs, recording, start, stop, reset };
}
