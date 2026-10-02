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

/** Silence detection ignores the start of a take, where the turn tone plays. */
const SPEECH_DETECTION_DELAY_MS = 700;
/** How much speech must be heard before a silence may end the take. */
const MIN_SPEECH_BEFORE_AUTOSTOP_MS = 1_000;
/** How long before an auto-stop the caller is told it is coming. */
const SILENCE_WARNING_MS = 3_000;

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
  silenceStopMs,
  onLevel,
  onSilence,
}: {
  maxDurationMs: number;
  // Called from the recorder's own stop event with the finished take — how a
  // caller saves automatically without watching `status` in an effect.
  onRecorded?: (recording: Recording) => void;
  // AI-05: stop by itself once the learner has spoken and then stayed
  // silent this long — how a conversation knows an answer is over.
  silenceStopMs?: number;
  // Microphone level, 0–1, once per animation frame while recording. A
  // callback rather than state so a level meter never re-renders the page.
  onLevel?: (level: number) => void;
  // While an auto-stop is counting down after a silence: the milliseconds
  // left, or null once the learner speaks again (or nothing is pending).
  onSilence?: (remainingMs: number | null) => void;
}) {
  const onRecordedRef = useRef(onRecorded);
  const onLevelRef = useRef(onLevel);
  const onSilenceRef = useRef(onSilence);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
    onLevelRef.current = onLevel;
    onSilenceRef.current = onSilence;
  }, [onRecorded, onLevel, onSilence]);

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
  const meterRef = useRef<{ context: AudioContext; frame: number } | null>(null);

  const releaseMicrophone = useCallback(() => {
    if (tickRef.current) clearInterval(tickRef.current);
    tickRef.current = null;
    if (meterRef.current) {
      cancelAnimationFrame(meterRef.current.frame);
      void meterRef.current.context.close().catch(() => undefined);
      meterRef.current = null;
    }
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

  // Level meter and silence detection, on the same stream the recorder
  // uses. The speech threshold adapts to the room: it sits a margin above
  // the quietest level heard so far, so a fan or traffic is not "speech".
  const watchLevel = useCallback((stream: MediaStream, recorder: MediaRecorder, stopAfterSilenceMs: number | undefined) => {
    const AudioContextClass = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    let noiseFloor = 0.01;
    // Speech must add up to a full second before a silence can end the take:
    // a cough, a tap on the desk or the turn tone is not an answer.
    let voicedMs = 0;
    let lastVoiceAt = Date.now();
    let lastFrameAt = Date.now();
    let warned = false;
    // The turn tone plays as the take starts; the microphone hears it.
    const listenFrom = Date.now() + SPEECH_DETECTION_DELAY_MS;

    const tick = () => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (const sample of samples) sum += sample * sample;
      const rms = Math.sqrt(sum / samples.length);
      const now = Date.now();
      const frameMs = Math.min(100, now - lastFrameAt);
      lastFrameAt = now;
      onLevelRef.current?.(Math.min(1, rms * 8));

      if (now >= listenFrom) {
        noiseFloor = Math.min(Math.max(noiseFloor * 1.002, 0.004), rms > 0 ? Math.max(rms, 0.004) : noiseFloor);
        const threshold = Math.max(0.018, noiseFloor * 3);
        if (rms > threshold) {
          voicedMs += frameMs;
          lastVoiceAt = now;
          if (warned) {
            warned = false;
            onSilenceRef.current?.(null);
          }
        }
      } else {
        lastVoiceAt = now;
      }

      const silentMs = now - lastVoiceAt;
      if (stopAfterSilenceMs && voicedMs >= MIN_SPEECH_BEFORE_AUTOSTOP_MS && recorder.state === "recording") {
        if (silentMs > stopAfterSilenceMs) {
          onSilenceRef.current?.(null);
          recorder.stop();
          return;
        }
        // Warn for the last stretch, so a learner who is only thinking can carry on.
        const remaining = stopAfterSilenceMs - silentMs;
        if (remaining <= SILENCE_WARNING_MS) {
          warned = true;
          onSilenceRef.current?.(remaining);
        }
      }
      if (meterRef.current) meterRef.current.frame = requestAnimationFrame(tick);
    };
    meterRef.current = { context, frame: requestAnimationFrame(tick) };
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

    if (silenceStopMs || onLevelRef.current) watchLevel(stream, recorder, silenceStopMs);

    tickRef.current = setInterval(() => {
      const elapsed = Date.now() - startedAtRef.current;
      setElapsedMs(elapsed);
      if (elapsed >= maxDurationMs && recorder.state === "recording") recorder.stop();
    }, 200);
  }, [maxDurationMs, releaseMicrophone, revokeUrl, silenceStopMs, watchLevel]);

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
