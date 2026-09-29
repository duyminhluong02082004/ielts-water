import type { ListeningSection } from "../../types/listening.types";
import type { SectionPlaybackApi } from "../../lib/listening-exam/useSectionPlayback";

type ListeningTranscriptPanelProps = {
  section: ListeningSection;
  playback: SectionPlaybackApi;
};

/**
 * Timestamped transcript — clicking a line seeks the section's audio there
 * (exact for a real <audio> element, best-effort re-synthesis for the TTS
 * fallback; see useSectionPlayback's module doc) and highlights whichever
 * line is currently playing.
 */
export function ListeningTranscriptPanel({ section, playback }: ListeningTranscriptPanelProps) {
  return (
    <div className="space-y-2">
      {section.transcript.map((segment, index) => {
        const isActive = playback.activeSegmentIndex === index;

        return (
          <button
            key={segment.id}
            type="button"
            onClick={() => playback.seekToSegment(index)}
            disabled={playback.status === "unsupported"}
            className={`flex w-full items-start gap-3 rounded-xl px-3 py-2 text-left text-base leading-7 transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isActive ? "bg-cyan-50 ring-1 ring-cyan-300" : "hover:bg-slate-50"
            }`}
          >
            <span className="mt-0.5 shrink-0 rounded-full border border-slate-300 bg-white px-2 py-0.5 text-xs tabular-nums text-slate-500">
              {formatTimestamp(segment.startTime)}
            </span>
            <span className="text-slate-700">
              {segment.speaker ? <span className="font-bold text-slate-900">{segment.speaker}: </span> : null}
              {segment.text}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function formatTimestamp(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
