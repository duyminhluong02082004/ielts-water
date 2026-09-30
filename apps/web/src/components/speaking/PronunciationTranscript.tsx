"use client";

import { useEffect, useRef, useState } from "react";
import type { PronunciationWord, PronunciationWordStatus } from "../../lib/api/speakingClient";
import { usePronunciation } from "../../lib/speaking/usePronunciation";

const STATUS_STYLE: Record<PronunciationWordStatus, { icon: string; label: string; word: string; badge: string }> = {
  correct: {
    icon: "✓",
    label: "Đúng",
    word: "decoration-emerald-500 text-slate-900 hover:bg-emerald-50",
    badge: "bg-emerald-100 text-emerald-800",
  },
  needs_improvement: {
    icon: "⚠",
    label: "Cần cải thiện",
    word: "decoration-amber-500 bg-amber-50 text-amber-900 hover:bg-amber-100",
    badge: "bg-amber-100 text-amber-900",
  },
  incorrect: {
    icon: "✗",
    label: "Chưa đúng",
    word: "decoration-rose-500 bg-rose-50 text-rose-800 hover:bg-rose-100",
    badge: "bg-rose-100 text-rose-800",
  },
};

const FAILURE_MESSAGES: Record<string, string> = {
  AUDIO_UNREADABLE: "Không đọc được bản ghi này để chấm phát âm.",
  AUDIO_TOO_LONG: "Bản ghi quá dài để chấm phát âm.",
  PROVIDER_TIMEOUT: "Dịch vụ chấm phát âm phản hồi quá lâu.",
  PROVIDER_ERROR: "Dịch vụ chấm phát âm đang gặp lỗi.",
  TRANSCODE_FAILED: "Không chuyển đổi được bản ghi để chấm phát âm.",
};

/**
 * What the learner actually said, word by word, coloured by how clearly each
 * word was pronounced. Scores come from the pronunciation provider and are
 * 0–100 accuracy for that word — not an IELTS band, and nothing here turns
 * them into one. Nothing is compared with the sample answer.
 */
export function PronunciationTranscript({ recordingId, playbackUrl }: { recordingId: string; playbackUrl: string }) {
  const { state, retry } = usePronunciation(recordingId);
  const [selected, setSelected] = useState<number | null>(null);

  if (state.kind === "loading") return <Shell><p className="text-sm text-slate-500">Đang tải phân tích phát âm…</p></Shell>;
  if (state.kind === "error") return <Shell><p className="text-sm text-slate-500">Chưa tải được phân tích phát âm. Hãy tải lại trang.</p></Shell>;

  const { assessment, timedOut } = state;

  if (assessment.status === "not_available") {
    return (
      <Shell>
        <p className="text-sm text-slate-500">Chấm phát âm từng từ chưa được bật trên máy chủ này.</p>
      </Shell>
    );
  }

  if (assessment.status === "pending" || assessment.status === "processing") {
    return (
      <Shell>
        {timedOut ? (
          <p className="text-sm text-slate-600">Phân tích đang lâu hơn bình thường. Hãy tải lại trang sau ít phút.</p>
        ) : (
          <p className="flex items-center gap-2 text-sm text-slate-600" aria-live="polite">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-cyan-600" aria-hidden />
            Đang nhận diện lời nói và phân tích phát âm…
          </p>
        )}
      </Shell>
    );
  }

  if (assessment.status === "failed") {
    return (
      <Shell>
        <p role="alert" className="text-sm text-rose-700">
          {FAILURE_MESSAGES[assessment.errorCode ?? ""] ?? "Chưa chấm được phát âm."} Bản ghi của bạn vẫn được lưu.
        </p>
        <button
          type="button"
          onClick={() => void retry()}
          className="mt-3 min-h-11 rounded-2xl border border-cyan-600 px-4 text-sm font-black text-cyan-700 hover:bg-cyan-50"
        >
          Chấm lại
        </button>
      </Shell>
    );
  }

  if (assessment.words.length === 0) {
    return (
      <Shell>
        <p className="text-sm text-slate-600">
          Không nhận diện được lời nói trong bản ghi này, nên chưa có gì để chấm. Hãy nói gần micro hơn rồi ghi âm lại.
        </p>
      </Shell>
    );
  }

  const counts = assessment.words.reduce(
    (tally, word) => ({ ...tally, [word.status]: tally[word.status] + 1 }),
    { correct: 0, needs_improvement: 0, incorrect: 0 } as Record<PronunciationWordStatus, number>,
  );
  const active = selected === null ? null : assessment.words[selected];

  return (
    <Shell>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-slate-600">
          Điểm phát âm:{" "}
          <span className="text-lg font-black text-slate-950">
            {assessment.overallScore === null ? "—" : Math.round(assessment.overallScore)}/100
          </span>
        </p>
        <p className="text-xs text-slate-500">
          ✓ {counts.correct} · ⚠ {counts.needs_improvement} · ✗ {counts.incorrect}
        </p>
      </div>

      <p className="mt-3 flex flex-wrap gap-x-1 gap-y-1.5 text-[17px] leading-8" aria-label="Lời bạn đã nói">
        {assessment.words.map((word, index) => {
          const style = STATUS_STYLE[word.status];
          return (
            <button
              key={index}
              type="button"
              onClick={() => setSelected(index === selected ? null : index)}
              aria-pressed={index === selected}
              aria-label={`${word.display}: ${style.label}${word.pronunciationScore === null ? "" : `, ${Math.round(word.pronunciationScore)}/100`}`}
              className={`rounded-md px-1 underline decoration-2 underline-offset-4 transition ${style.word} ${
                index === selected ? "ring-2 ring-cyan-600" : ""
              }`}
            >
              {word.display}
            </button>
          );
        })}
      </p>

      {active ? <WordDetail key={selected} word={active} playbackUrl={playbackUrl} /> : null}

      <p className="mt-4 text-xs leading-relaxed text-slate-500">
        Bấm vào một từ để xem chi tiết và nghe lại. Điểm 0–100 là độ chính xác phát âm của chính những từ bạn nói, do
        Azure AI Speech chấm — không phải band IELTS Speaking.
      </p>
    </Shell>
  );
}

function WordDetail({ word, playbackUrl }: { word: PronunciationWord; playbackUrl: string }) {
  const style = STATUS_STYLE[word.status];
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    return () => audio?.pause();
  }, []);

  // Seek to the word, play, and stop at its end. A little padding either
  // side, because a word clipped exactly at its boundary sounds cut off.
  const listen = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    const start = Math.max(0, word.startTime - 0.12);
    const end = word.endTime + 0.15;

    const stopAtEnd = () => {
      if (audio.currentTime >= end) {
        audio.pause();
        audio.removeEventListener("timeupdate", stopAtEnd);
      }
    };
    audio.removeEventListener("timeupdate", stopAtEnd);
    audio.addEventListener("timeupdate", stopAtEnd);

    try {
      audio.currentTime = start;
      await audio.play();
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4" role="region" aria-label={`Chi tiết từ ${word.display}`}>
      <audio
        ref={audioRef}
        src={playbackUrl}
        preload="auto"
        className="hidden"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xl font-black text-slate-950">“{word.word}”</span>
        <span className={`rounded-full px-3 py-1 text-xs font-black ${style.badge}`}>
          {style.icon} {style.label}
        </span>
        <span className="text-sm font-bold text-slate-700">
          {word.pronunciationScore === null ? "—" : `${Math.round(word.pronunciationScore)}/100`}
        </span>
        <button
          type="button"
          onClick={() => void listen()}
          disabled={playing}
          className="ml-auto min-h-11 rounded-2xl bg-cyan-600 px-4 text-sm font-black text-white hover:bg-cyan-700 disabled:opacity-60"
        >
          {playing ? "Đang phát…" : "▶ Nghe đoạn này"}
        </button>
      </div>
      <p className="mt-2 text-sm text-slate-700">{word.feedback}</p>
      {word.phonemes.length ? (
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Các âm trong từ">
          {word.phonemes.map((phoneme, index) => {
            const score = phoneme.score;
            const tone =
              score === null
                ? "bg-white text-slate-600"
                : score >= 80
                  ? "bg-emerald-100 text-emerald-800"
                  : score >= 60
                    ? "bg-amber-100 text-amber-900"
                    : "bg-rose-100 text-rose-800";
            return (
              <li key={index} className={`rounded-lg px-2 py-1 text-xs font-bold ${tone}`}>
                /{phoneme.phoneme}/{score === null ? "" : ` ${Math.round(score)}`}
              </li>
            );
          })}
        </ul>
      ) : null}
      <p className="mt-2 text-xs text-slate-500">
        {word.startTime.toFixed(2)}s – {word.endTime.toFixed(2)}s trong bản ghi
      </p>
      {failed ? <p className="mt-2 text-xs text-rose-700">Không phát được đoạn này. Hãy tải lại trang.</p> : null}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-black uppercase tracking-[0.18em] text-cyan-700">Phát âm từng từ</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}
