"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { listAttempts, type AttemptResource } from "../../lib/api/attemptsClient";
import {
  listRecordings,
  listSpeakingMockTests,
  listSpeakingTopics,
  type SpeakingRecording,
} from "../../lib/api/speakingClient";
import { RecordingPlayer } from "./RecordingPlayer";
import { SpeakingPageFrame, SpeakingPageHeader, SpeakingSignInPrompt } from "./SpeakingPageHeader";
import { formatDuration, getLessonKindLabel, getSpeakingFailureMessage } from "./speakingLabels";

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; items: AttemptResource[]; nextCursor: string | null; titles: Record<string, string> };

export function SpeakingHistoryPage() {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <SpeakingPageFrame narrow>
        <Link href="/speaking" className="text-sm font-bold text-cyan-700 hover:underline">
          ← IELTS Speaking
        </Link>
        <div className="mt-4">
          <SpeakingPageHeader
            title="Lịch sử Speaking"
            description="Mọi phiên luyện tập và bài thi thử bạn đã hoàn thành, mới nhất trước."
            actions={
              <Link
                href="/speaking/progress"
                className="inline-flex rounded-2xl border border-cyan-600 px-4 py-2 text-sm font-black text-cyan-700 hover:bg-cyan-50"
              >
                Tiến độ
              </Link>
            }
          />
        </div>
        {account.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {account.status === "signed-out" ? (
          <SpeakingSignInPrompt message="Đăng nhập để xem lịch sử Speaking của bạn." />
        ) : null}
        {account.status === "signed-in" ? <History /> : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

function History() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      listAttempts({ skill: "SPEAKING", status: "SUBMITTED" }),
      listSpeakingTopics(),
      listSpeakingMockTests(),
    ]).then(([attempts, topics, mockTests]) => {
      if (cancelled) return;
      if (!attempts.ok) {
        setState({ kind: "error" });
        return;
      }
      const titles: Record<string, string> = {
        ...(topics.ok ? Object.fromEntries(topics.data.map((topic) => [topic.slug, topic.title])) : {}),
        ...(mockTests.ok ? Object.fromEntries(mockTests.data.flatMap((test) => [[test.slug, test.title], [test.slug.replace(/^spk-mock-/, "spk-live-"), test.title]])) : {}),
      };
      setState({ kind: "ready", items: attempts.items, nextCursor: attempts.nextCursor, titles });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMore = async () => {
    if (state.kind !== "ready" || !state.nextCursor) return;
    setLoadingMore(true);
    const more = await listAttempts({ skill: "SPEAKING", status: "SUBMITTED", cursor: state.nextCursor });
    setLoadingMore(false);
    if (more.ok) setState({ ...state, items: [...state.items, ...more.items], nextCursor: more.nextCursor });
  };

  if (state.kind === "loading") return <p className="text-sm text-slate-500">Đang tải…</p>;
  if (state.kind === "error") return <p className="text-sm text-rose-700">Không thể tải lịch sử. Hãy thử lại.</p>;

  if (state.items.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center">
        <p className="text-sm text-slate-600">Bạn chưa hoàn thành phiên luyện Speaking nào.</p>
        <Link href="/speaking" className="mt-4 inline-flex rounded-2xl bg-cyan-600 px-5 py-3 text-sm font-black text-white">
          Bắt đầu luyện nói
        </Link>
      </div>
    );
  }

  return (
    <>
      <ol className="space-y-3">
        {state.items.map((attempt) => (
          <HistoryRow key={attempt.id} attempt={attempt} title={state.titles[attempt.contentRef.lessonId]} />
        ))}
      </ol>
      {state.nextCursor ? (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="mt-6 w-full rounded-2xl border border-slate-300 bg-white py-3 text-sm font-black text-slate-700 hover:border-slate-400 disabled:opacity-60"
        >
          {loadingMore ? "Đang tải…" : "Xem thêm"}
        </button>
      ) : null}
    </>
  );
}

function HistoryRow({ attempt, title }: { attempt: AttemptResource; title: string | undefined }) {
  const [recordings, setRecordings] = useState<SpeakingRecording[] | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const togglePlayback = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (recordings) return;
    const result = await listRecordings(attempt.id);
    if (result.ok) setRecordings(result.data);
    else setError(getSpeakingFailureMessage(result.failure));
  };

  return (
    <li className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">
            {getLessonKindLabel(attempt.contentRef.lessonId)}
          </p>
          <h2 className="mt-1 text-lg font-black text-slate-950">{title ?? "Chủ đề Speaking"}</h2>
          <p className="mt-1 text-sm text-slate-600">
            Thời gian luyện: {formatDuration(attempt.timeSpentSeconds)} · Ghi âm:{" "}
            {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleDateString("vi-VN") : "—"} ·{" "}
            {attempt.responses.length} bản ghi
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/speaking/sessions/${attempt.id}`}
            className="inline-flex min-h-11 items-center rounded-2xl bg-cyan-600 px-4 text-sm font-black text-white hover:bg-cyan-700"
          >
            Xem lại
          </Link>
          <button
            type="button"
            onClick={() => void togglePlayback()}
            className="min-h-11 rounded-2xl border border-cyan-600 px-4 text-sm font-black text-cyan-700 hover:bg-cyan-50"
          >
            {open ? "Ẩn bản ghi" : "▶ Nghe bản ghi"}
          </button>
        </div>
      </div>

      {open ? (
        <div className="mt-4 space-y-2">
          {error ? <p className="text-sm text-rose-700">{error}</p> : null}
          {!error && !recordings ? <p className="text-sm text-slate-500">Đang tải bản ghi…</p> : null}
          {recordings && recordings.length === 0 ? (
            <p className="text-sm text-slate-500">Phiên này không còn bản ghi nào.</p>
          ) : null}
          {recordings?.map((recording, index) => (
            <div key={recording.id}>
              <p className="mb-1 text-xs font-bold text-slate-500">
                Bản ghi {index + 1} · {formatDuration(recording.durationMs / 1000)}
              </p>
              <RecordingPlayer src={recording.playbackUrl} durationMs={recording.durationMs} />
            </div>
          ))}
        </div>
      ) : null}
    </li>
  );
}
