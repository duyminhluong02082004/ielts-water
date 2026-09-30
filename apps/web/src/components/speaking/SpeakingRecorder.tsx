"use client";

import { useState } from "react";
import type { SpeakingRecording } from "../../lib/api/speakingClient";
import type { AnswerRecorder } from "../../lib/speaking/useAnswerRecorder";
import { RecordingPlayer } from "./RecordingPlayer";
import { PronunciationTranscript } from "./PronunciationTranscript";
import { SpeakingTimer } from "./SpeakingTimer";
import {
  MICROPHONE_DENIED_MESSAGE,
  RECORDING_UNSUPPORTED_MESSAGE,
  getRecorderErrorMessage,
  getSpeakingFailureMessage,
} from "./speakingLabels";

type StatusChip = { label: string; className: string };

function statusChip(answer: AnswerRecorder, saved: SpeakingRecording | null): StatusChip {
  if (answer.status === "requesting") return { label: "Đang xin quyền micro", className: "bg-slate-100 text-slate-700" };
  if (answer.status === "recording") return { label: "Đang ghi âm", className: "bg-rose-100 text-rose-700" };
  if (answer.saveState === "saving") return { label: "Đang lưu", className: "bg-cyan-50 text-cyan-800" };
  if (answer.saveState === "failed") return { label: "Chưa lưu được", className: "bg-amber-100 text-amber-800" };
  if (answer.saveState === "saved" || (answer.status === "idle" && saved)) {
    return { label: "Đã lưu", className: "bg-emerald-100 text-emerald-800" };
  }
  if (answer.status === "stopped") return { label: "Đã dừng — nghe thử rồi lưu", className: "bg-slate-100 text-slate-700" };
  if (answer.status === "denied") return { label: "Micro bị chặn", className: "bg-rose-100 text-rose-700" };
  return { label: "Sẵn sàng", className: "bg-slate-100 text-slate-700" };
}

/**
 * The record → stop → listen → save loop for one answer. The recorder itself
 * is owned by the page (so Part 2 can start it when preparation ends); this
 * only renders it. Re-recording over a saved answer always asks first.
 */
export function SpeakingRecorder({
  answer,
  saved,
  startLabel = "Bắt đầu ghi âm",
  hideStart = false,
  showPronunciation = true,
}: {
  answer: AnswerRecorder;
  saved: SpeakingRecording | null;
  startLabel?: string;
  // Part 2 starts speaking from its own flow, not from this button.
  hideStart?: boolean;
  // Off in the mock test: like the real exam, feedback waits for the review.
  showPronunciation?: boolean;
}) {
  const [confirmingReplace, setConfirmingReplace] = useState(false);
  const chip = statusChip(answer, saved);
  const maxSeconds = Math.round(answer.maxDurationMs / 1000);
  const elapsedSeconds = answer.elapsedMs / 1000;

  if (!answer.isSupported) {
    return <Notice tone="error">{RECORDING_UNSUPPORTED_MESSAGE}</Notice>;
  }

  const hasSavedAnswer = Boolean(saved);
  const requestRecord = () => {
    if (hasSavedAnswer) setConfirmingReplace(true);
    else void answer.start();
  };

  const showSavedPlayer =
    saved && answer.status !== "recording" && answer.status !== "requesting" && (answer.status === "idle" || answer.saveState === "saved");
  const showLocalPreview = answer.recording && answer.status === "stopped" && answer.saveState !== "saved";

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={`rounded-full px-3 py-1 text-xs font-black ${chip.className}`} aria-live="polite">
          {chip.label}
        </span>
        {answer.status === "recording" ? (
          <span className="flex items-center gap-2 text-xs font-bold text-rose-700">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" aria-hidden />
            Tự dừng sau {maxSeconds} giây
          </span>
        ) : null}
      </div>

      {answer.status === "recording" ? (
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center">
          <SpeakingTimer
            label="Thời gian nói"
            seconds={elapsedSeconds}
            limitSeconds={maxSeconds}
            tone={answer.maxDurationMs - answer.elapsedMs <= 15_000 ? "warning" : "active"}
          />
          <button
            type="button"
            onClick={answer.stop}
            className="min-h-14 flex-1 rounded-2xl bg-rose-600 px-6 py-4 text-base font-black text-white shadow-sm hover:bg-rose-700"
          >
            ■ Dừng ghi âm
          </button>
        </div>
      ) : null}

      {answer.status === "requesting" ? (
        <p className="mt-4 text-sm text-slate-600">Hãy bấm “Cho phép” khi trình duyệt hỏi quyền dùng micro.</p>
      ) : null}

      {answer.status === "denied" ? (
        <div className="mt-4 space-y-3">
          <Notice tone="error">{MICROPHONE_DENIED_MESSAGE}</Notice>
          <SecondaryButton onClick={() => void answer.start()}>Thử lại</SecondaryButton>
        </div>
      ) : null}

      {answer.status === "error" && answer.error ? (
        <div className="mt-4 space-y-3">
          <Notice tone="error">{getRecorderErrorMessage(answer.error)}</Notice>
          <SecondaryButton onClick={() => void answer.start()}>Ghi âm lại</SecondaryButton>
        </div>
      ) : null}

      {showLocalPreview && answer.recording ? (
        <div className="mt-4 space-y-3">
          <RecordingPlayer key={answer.recording.url} src={answer.recording.url} durationMs={answer.recording.durationMs} />
          {answer.saveState === "failed" && answer.saveFailure ? (
            <Notice tone="warning">{getSpeakingFailureMessage(answer.saveFailure)}</Notice>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {answer.saveState === "saving" ? (
              <span className="text-sm font-semibold text-slate-600">Đang lưu bản ghi…</span>
            ) : (
              <>
                <PrimaryButton onClick={answer.saveNow}>
                  {answer.saveState === "failed" ? "Thử lưu lại" : "Lưu bản ghi"}
                </PrimaryButton>
                <SecondaryButton onClick={() => void answer.start()}>Ghi lại</SecondaryButton>
              </>
            )}
          </div>
          {hasSavedAnswer && answer.saveState !== "saving" ? (
            <p className="text-xs text-slate-500">Lưu bản ghi này sẽ thay thế bản ghi trước của câu hỏi.</p>
          ) : null}
        </div>
      ) : null}

      {showSavedPlayer && saved ? (
        <div className="mt-4 space-y-3">
          <RecordingPlayer key={saved.id} src={saved.playbackUrl} durationMs={saved.durationMs} />
          {!confirmingReplace && !hideStart ? <SecondaryButton onClick={requestRecord}>Ghi lại</SecondaryButton> : null}
          {showPronunciation ? (
            <PronunciationTranscript key={`pronunciation-${saved.id}`} recordingId={saved.id} playbackUrl={saved.playbackUrl} />
          ) : null}
        </div>
      ) : null}

      {answer.status === "idle" && !saved && !hideStart ? (
        <button
          type="button"
          onClick={requestRecord}
          className="mt-4 flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-cyan-600 px-6 py-4 text-base font-black text-white shadow-sm hover:bg-cyan-700"
        >
          <span aria-hidden className="text-2xl">🎙</span>
          {startLabel}
        </button>
      ) : null}

      {confirmingReplace ? (
        <div role="alertdialog" aria-label="Xác nhận ghi âm lại" className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-bold text-amber-900">Ghi âm lại sẽ thay thế bản ghi trước. Tiếp tục?</p>
          <div className="mt-3 flex gap-2">
            <SecondaryButton onClick={() => setConfirmingReplace(false)}>Huỷ</SecondaryButton>
            <PrimaryButton
              onClick={() => {
                setConfirmingReplace(false);
                void answer.start();
              }}
            >
              Ghi lại
            </PrimaryButton>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Notice({ tone, children }: { tone: "error" | "warning"; children: React.ReactNode }) {
  const className = tone === "error" ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-900";
  return (
    <p role="alert" className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${className}`}>
      {children}
    </p>
  );
}

export function PrimaryButton({ onClick, children, disabled }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-11 rounded-2xl bg-cyan-600 px-5 py-2.5 text-sm font-black text-white hover:bg-cyan-700 disabled:cursor-not-allowed disabled:bg-slate-300"
    >
      {children}
    </button>
  );
}

export function SecondaryButton({ onClick, children, disabled }: { onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="min-h-11 rounded-2xl border border-cyan-600 px-5 py-2.5 text-sm font-black text-cyan-700 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {children}
    </button>
  );
}
