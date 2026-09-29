"use client";

import { useState, type RefObject } from "react";
import type { ListeningSection } from "../../types/listening.types";
import { PLAYBACK_RATES, type SectionPlaybackApi } from "../../lib/listening-exam/useSectionPlayback";

type ListeningAudioPlayerProps = {
  section: ListeningSection;
  playback: SectionPlaybackApi;
  audioRef: RefObject<HTMLAudioElement | null>;
};

function formatTime(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) ? Math.max(0, totalSeconds) : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = Math.floor(safe % 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Hybrid audio player: a real <audio> element with true seek/progress/
 * duration/speed/volume when `section.audioUrl` is present, else the
 * browser-TTS controls (play/pause/restart/speed/play-count, no seek —
 * Web Speech API has no elapsed-time clock within an utterance). One
 * component, one interface (SectionPlaybackApi), so ListeningExamPage never
 * has to branch on which mode a section is in.
 */
export function ListeningAudioPlayer({ section, playback, audioRef }: ListeningAudioPlayerProps) {
  const [volume, setVolume] = useState(1);

  if (playback.status === "unsupported") {
    return (
      <p className="mt-2 text-base text-rose-700">
        Trình duyệt này không hỗ trợ đọc văn bản thành giọng nói. Hãy thử Chrome hoặc Edge trên máy tính.
      </p>
    );
  }

  return (
    <div className="mt-3">
      {playback.mode === "audio" ? (
        <audio
          ref={audioRef}
          src={section.audioUrl ?? undefined}
          preload="metadata"
          onVolumeChange={(event) => setVolume(event.currentTarget.volume)}
          className="hidden"
        />
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        {playback.status === "idle" || playback.status === "finished" ? (
          <button
            type="button"
            onClick={playback.playFromStart}
            className="rounded-xl bg-cyan-700 px-6 py-3 text-base font-bold text-white hover:bg-cyan-800"
          >
            ▶ Phát từ đầu
          </button>
        ) : null}

        {playback.status === "playing" ? (
          <button
            type="button"
            onClick={playback.pause}
            className="rounded-xl bg-slate-800 px-6 py-3 text-base font-bold text-white hover:bg-slate-900"
          >
            ⏸ Tạm dừng
          </button>
        ) : null}

        {playback.status === "paused" ? (
          <button
            type="button"
            onClick={playback.resume}
            className="rounded-xl bg-cyan-700 px-6 py-3 text-base font-bold text-white hover:bg-cyan-800"
          >
            ▶ Tiếp tục
          </button>
        ) : null}

        {playback.status === "playing" || playback.status === "paused" ? (
          <button
            type="button"
            onClick={playback.playFromStart}
            className="rounded-xl border border-slate-300 px-5 py-3 text-base font-bold text-slate-700 hover:bg-slate-50"
          >
            ↺ Phát lại từ đầu
          </button>
        ) : null}

        <span className="text-sm text-slate-500">
          {playback.status === "playing"
            ? "Đang phát…"
            : playback.status === "paused"
              ? "Đã tạm dừng"
              : playback.status === "finished"
                ? "Đã phát xong"
                : "Chưa phát"}
        </span>
      </div>

      {playback.mode === "audio" ? (
        <div className="mt-3 flex items-center gap-3">
          <span className="w-12 text-sm tabular-nums text-slate-500">{formatTime(playback.currentTime)}</span>
          <input
            type="range"
            min={0}
            max={Math.max(playback.duration, 0.1)}
            step={0.1}
            value={Math.min(playback.currentTime, playback.duration)}
            onChange={(event) => {
              const audio = audioRef.current;
              if (audio) audio.currentTime = Number(event.target.value);
            }}
            className="h-2 flex-1 accent-cyan-700"
            aria-label="Vị trí phát"
          />
          <span className="w-12 text-sm tabular-nums text-slate-500">{formatTime(playback.duration)}</span>

          <label className="flex items-center gap-1 text-sm text-slate-500">
            🔊
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(event) => {
                const audio = audioRef.current;
                const next = Number(event.target.value);
                setVolume(next);
                if (audio) audio.volume = next;
              }}
              className="h-2 w-20 accent-cyan-700"
              aria-label="Âm lượng"
            />
          </label>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-slate-500">Tốc độ đọc:</span>
        {PLAYBACK_RATES.map((rate) => (
          <button
            key={rate}
            type="button"
            onClick={() => playback.setRate(rate)}
            aria-pressed={playback.rate === rate}
            className={`rounded-full border px-4 py-1.5 text-sm font-bold ${
              playback.rate === rate
                ? "border-cyan-700 bg-cyan-700 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {rate === 1 ? "Bình thường" : rate < 1 ? "Chậm" : "Nhanh"}
          </button>
        ))}
        {playback.playCount > 0 ? (
          <span className="ml-auto text-sm text-slate-400">Đã phát {playback.playCount} lần</span>
        ) : null}
      </div>
    </div>
  );
}
