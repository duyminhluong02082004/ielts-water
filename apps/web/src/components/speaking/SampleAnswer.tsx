"use client";

import { useScriptPlayback } from "../../lib/listening-exam/useScriptPlayback";
import type { SampleAnswerLine } from "../../lib/api/speakingClient";

/**
 * An original model answer, read aloud by the browser's own speech engine
 * (the same no-vendor TTS Listening uses). Each sentence is its own line, so
 * clicking one replays just that sentence — the "timestamp" of a sample with
 * no recorded audio file behind it.
 */
export function SampleAnswer({ lines }: { lines: SampleAnswerLine[] }) {
  const playback = useScriptPlayback(lines);
  const unsupported = playback.status === "unsupported";

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black uppercase tracking-[0.18em] text-cyan-700">Câu trả lời mẫu</h3>
          <p className="mt-1 text-xs text-slate-500">
            Do IELTS Water tự biên soạn để tham khảo cách triển khai ý — không phải đáp án duy nhất.
          </p>
        </div>
        {unsupported ? null : (
          <div className="flex flex-wrap gap-2">
            {playback.status === "playing" ? (
              <button type="button" onClick={playback.pause} className={buttonClass}>❚❚ Tạm dừng</button>
            ) : playback.status === "paused" ? (
              <button type="button" onClick={playback.resume} className={buttonClass}>▶ Tiếp tục</button>
            ) : (
              <button type="button" onClick={playback.playFromStart} className={buttonClass}>▶ Nghe mẫu</button>
            )}
            {playback.status === "playing" || playback.status === "paused" ? (
              <button type="button" onClick={playback.stop} className={buttonClass}>■ Dừng</button>
            ) : null}
          </div>
        )}
      </div>

      <ol className="mt-4 space-y-1">
        {lines.map((line, index) => {
          const active = playback.currentLineIndex === index || playback.replayingLineIndex === index;
          return (
            <li key={index}>
              <button
                type="button"
                disabled={unsupported}
                onClick={() => playback.playLine(index)}
                title={unsupported ? undefined : "Nghe lại câu này"}
                className={`w-full rounded-xl px-3 py-2 text-left text-[15px] leading-relaxed transition ${
                  active ? "bg-cyan-50 text-cyan-900" : "text-slate-700 hover:bg-slate-50"
                } disabled:cursor-default disabled:hover:bg-transparent`}
              >
                <span className="mr-2 text-xs font-bold tabular-nums text-slate-400">{index + 1}</span>
                {line.text}
              </button>
            </li>
          );
        })}
      </ol>
      {unsupported ? (
        <p className="mt-3 text-xs text-slate-500">Trình duyệt này không hỗ trợ đọc văn bản, nên chỉ hiển thị phần chữ.</p>
      ) : (
        <p className="mt-3 text-xs text-slate-500">Bấm vào một câu để nghe lại riêng câu đó.</p>
      )}
    </section>
  );
}

const buttonClass =
  "rounded-xl border border-cyan-600 px-3 py-1.5 text-xs font-black text-cyan-700 hover:bg-cyan-50";
