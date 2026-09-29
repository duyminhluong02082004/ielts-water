"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ListeningSection } from "../../types/listening.types";
import { PLAYBACK_RATES, useScriptPlayback, type PlaybackRate } from "./useScriptPlayback";

export type SectionPlaybackMode = "audio" | "tts";
export type SectionPlaybackStatus = "idle" | "playing" | "paused" | "finished" | "unsupported";

export type SectionPlaybackApi = {
  mode: SectionPlaybackMode;
  status: SectionPlaybackStatus;
  currentTime: number;
  duration: number;
  rate: PlaybackRate;
  playCount: number;
  activeSegmentIndex: number;
  playFromStart: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  setRate: (rate: PlaybackRate) => void;
  /** Seeks to a transcript segment. Exact for real audio; best-effort
   * (re-synthesises from that line) for the TTS fallback — see the module
   * doc below. */
  seekToSegment: (segmentIndex: number) => void;
};

/**
 * One playback API regardless of whether this section has a real audioUrl.
 * `mode: "audio"` drives a real <audio> element (true seek/progress/
 * duration/speed) — attach `audioRef` to it. `mode: "tts"` falls back to
 * useScriptPlayback's live browser synthesis.
 *
 * The two modes can't offer identical fidelity: real audio's `currentTime`
 * ticks continuously and `seekToSegment` is an exact `currentTime` jump.
 * The TTS fallback has neither — Web Speech API exposes no elapsed-time
 * clock within an utterance — so `currentTime`/`duration` are derived from
 * the authored transcript timestamps (the segment currently speaking's
 * start time; the last segment's end time), and `seekToSegment` re-
 * synthesises speech starting at that one line rather than resuming a
 * continuous recording. Good enough for "jump to roughly here and keep
 * listening", not true audio scrubbing.
 */
/**
 * Returns a tuple, not one object, deliberately: `audioRef` must never sit
 * on the same object as the reactive `SectionPlaybackApi` fields, or every
 * property read off that object during render gets flagged as "accessing a
 * ref during render" — the linter can't tell which property is the ref
 * once one is mixed in, so it taints the whole object. Callers pass the api
 * to children that read state, and audioRef to the one place a real
 * <audio> element needs it (ListeningAudioPlayer's `<audio ref={audioRef}>`
 * and its own event handlers).
 */
export function useSectionPlayback(
  section: ListeningSection,
): [SectionPlaybackApi, React.RefObject<HTMLAudioElement | null>] {
  const mode: SectionPlaybackMode = section.audioUrl ? "audio" : "tts";

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioStatus, setAudioStatus] = useState<SectionPlaybackStatus>("idle");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audioRate, setAudioRateState] = useState<PlaybackRate>(1);
  const [audioPlayCount, setAudioPlayCount] = useState(0);

  useEffect(() => {
    if (mode !== "audio") return;
    const audio = audioRef.current;
    if (!audio) return;

    function handleTimeUpdate() {
      if (audio) setCurrentTime(audio.currentTime);
    }
    function handleLoadedMetadata() {
      if (audio) setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    }
    function handlePlay() {
      setAudioStatus("playing");
    }
    function handlePause() {
      setAudioStatus((previous) => (previous === "finished" ? previous : "paused"));
    }
    function handleEnded() {
      setAudioStatus("finished");
    }

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handleEnded);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handleEnded);
    };
  }, [mode, section.audioUrl]);

  const tts = useScriptPlayback(section.script);

  const audioPlayFromStart = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    audio.playbackRate = audioRate;
    void audio.play();
    setAudioPlayCount((count) => count + 1);
  }, [audioRate]);

  const audioSetRate = useCallback((next: PlaybackRate) => {
    setAudioRateState(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  }, []);

  const audioStop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setAudioStatus("idle");
  }, []);

  const audioSeekToSegment = useCallback(
    (segmentIndex: number) => {
      const segment = section.transcript[segmentIndex];
      const audio = audioRef.current;
      if (!segment || !audio) return;
      audio.currentTime = segment.startTime;
      void audio.play();
    },
    [section.transcript],
  );

  const ttsSeekToSegment = useCallback(
    (segmentIndex: number) => {
      tts.playLine(segmentIndex);
    },
    [tts],
  );

  const ttsActiveSegmentIndex = tts.currentLineIndex >= 0 ? tts.currentLineIndex : tts.replayingLineIndex ?? -1;
  const ttsDuration = section.transcript.at(-1)?.endTime ?? 0;
  const ttsCurrentTime =
    tts.currentLineIndex >= 0 ? (section.transcript[tts.currentLineIndex]?.startTime ?? 0) : 0;

  const api = useMemo<SectionPlaybackApi>(() => {
    if (mode === "audio") {
      return {
        mode,
        status: audioStatus,
        currentTime,
        duration,
        rate: audioRate,
        playCount: audioPlayCount,
        activeSegmentIndex: section.transcript.findIndex(
          (segment) => currentTime >= segment.startTime && currentTime < segment.endTime,
        ),
        playFromStart: audioPlayFromStart,
        pause: () => audioRef.current?.pause(),
        resume: () => void audioRef.current?.play(),
        stop: audioStop,
        setRate: audioSetRate,
        seekToSegment: audioSeekToSegment,
      };
    }

    return {
      mode,
      status: tts.status,
      currentTime: ttsCurrentTime,
      duration: ttsDuration,
      rate: tts.rate,
      playCount: tts.playCount,
      activeSegmentIndex: ttsActiveSegmentIndex,
      playFromStart: tts.playFromStart,
      pause: tts.pause,
      resume: tts.resume,
      stop: tts.stop,
      setRate: tts.setRate,
      seekToSegment: ttsSeekToSegment,
    };
  }, [
    mode,
    audioStatus,
    currentTime,
    duration,
    audioRate,
    audioPlayCount,
    section.transcript,
    audioPlayFromStart,
    audioStop,
    audioSetRate,
    audioSeekToSegment,
    tts.status,
    tts.rate,
    tts.playCount,
    tts.playFromStart,
    tts.pause,
    tts.resume,
    tts.stop,
    tts.setRate,
    ttsActiveSegmentIndex,
    ttsCurrentTime,
    ttsDuration,
    ttsSeekToSegment,
  ]);

  return [api, audioRef];
}

export { PLAYBACK_RATES };
