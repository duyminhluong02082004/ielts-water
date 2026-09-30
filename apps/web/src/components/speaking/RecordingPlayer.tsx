"use client";

import { useEffect, useRef, useState } from "react";
import { formatTimer } from "../../lib/reading-exam/timerUtils";

/**
 * Plays one recording — a local blob URL straight after recording, or a
 * signed server URL for a saved answer. Native <audio> underneath, same as
 * Listening's real-audio mode.
 *
 * A WebM file straight out of MediaRecorder often reports its duration as
 * Infinity (the recorder cannot write it into the header while still
 * recording), so the duration measured at recording time is the fallback.
 */
export function RecordingPlayer({ src, durationMs }: { src: string; durationMs?: number }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);
  const [volume, setVolume] = useState(1);
  const [failed, setFailed] = useState(false);

  const duration =
    mediaDuration !== null && Number.isFinite(mediaDuration) && mediaDuration > 0
      ? mediaDuration
      : (durationMs ?? 0) / 1000;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setCurrentTime(audio.currentTime);
    const onMeta = () => setMediaDuration(audio.duration);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onError = () => setFailed(true);

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onMeta);
    audio.addEventListener("durationchange", onMeta);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.removeEventListener("durationchange", onMeta);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [src]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play().catch(() => setFailed(true));
    else audio.pause();
  };

  const restart = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    void audio.play().catch(() => setFailed(true));
  };

  const seek = (value: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = value;
    setCurrentTime(value);
  };

  const changeVolume = (value: number) => {
    const audio = audioRef.current;
    if (audio) audio.volume = value;
    setVolume(value);
  };

  if (failed) {
    return (
      <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
        Không phát được bản ghi này. Hãy tải lại trang và thử lại.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3">
      <audio ref={audioRef} src={src} preload="metadata" className="hidden" />

      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Tạm dừng" : "Phát bản ghi"}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cyan-600 text-lg font-black text-white hover:bg-cyan-700"
      >
        {playing ? "❚❚" : "▶"}
      </button>

      <button
        type="button"
        onClick={restart}
        className="shrink-0 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 hover:border-slate-400"
      >
        ↺ Nghe lại từ đầu
      </button>

      <div className="flex min-w-[10rem] flex-1 items-center gap-2">
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          onChange={(event) => seek(Number(event.target.value))}
          aria-label="Vị trí phát"
          className="h-2 w-full accent-cyan-600"
        />
        <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-600">
          {formatTimer(Math.floor(currentTime))} / {formatTimer(Math.round(duration))}
        </span>
      </div>

      <label className="flex shrink-0 items-center gap-2 text-xs font-semibold text-slate-500">
        Âm lượng
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(event) => changeVolume(Number(event.target.value))}
          className="h-2 w-20 accent-cyan-600"
        />
      </label>
    </div>
  );
}
