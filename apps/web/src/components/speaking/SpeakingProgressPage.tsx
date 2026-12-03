"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import {
  getSpeakingProgress,
  listSpeakingMockTests,
  listSpeakingTopics,
  type SpeakingProgress,
} from "../../lib/api/speakingClient";
import { SpeakingPageFrame, SpeakingPageHeader, SpeakingSignInPrompt } from "./SpeakingPageHeader";
import { formatDuration, getLessonKindLabel } from "./speakingLabels";

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; progress: SpeakingProgress; titles: Record<string, string> };

/**
 * Facts about practice done — counts and durations. No band: Speaking has no
 * automated assessment yet, and a self-review is not a score.
 */
export function SpeakingProgressPage() {
  const { state: account } = useAccount();

  return (
    <ProductShell>
      <SpeakingPageFrame narrow>
        <Link href="/speaking" className="text-sm font-bold text-cyan-700 hover:underline">
          ← IELTS Speaking
        </Link>
        <div className="mt-4">
          <SpeakingPageHeader
            title="Tiến độ Speaking"
            description="Những gì bạn đã luyện, không phải điểm số. Ở đây chỉ có số liệu về việc luyện tập; nhận xét và band ước tính từ AI cho từng bài nằm ở trang xem lại của bài đó."
            actions={
              <Link
                href="/speaking/history"
                className="inline-flex rounded-2xl border border-cyan-600 px-4 py-2 text-sm font-black text-cyan-700 hover:bg-cyan-50"
              >
                Lịch sử
              </Link>
            }
          />
        </div>
        {account.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}
        {account.status === "signed-out" ? (
          <SpeakingSignInPrompt message="Đăng nhập để xem tiến độ Speaking của bạn." />
        ) : null}
        {account.status === "signed-in" ? <Progress /> : null}
      </SpeakingPageFrame>
    </ProductShell>
  );
}

function Progress() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getSpeakingProgress(), listSpeakingTopics(), listSpeakingMockTests()]).then(
      ([progress, topics, mockTests]) => {
        if (cancelled) return;
        if (!progress.ok) {
          setState({ kind: "error" });
          return;
        }
        const titles: Record<string, string> = {
          ...(topics.ok ? Object.fromEntries(topics.data.map((topic) => [topic.slug, topic.title])) : {}),
          ...(mockTests.ok ? Object.fromEntries(mockTests.data.flatMap((test) => [[test.slug, test.title], [test.slug.replace(/^spk-mock-/, "spk-live-"), test.title]])) : {}),
        };
        setState({ kind: "ready", progress: progress.data, titles });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") return <p className="text-sm text-slate-500">Đang tải…</p>;
  if (state.kind === "error") return <p className="text-sm text-rose-700">Không thể tải tiến độ. Hãy thử lại.</p>;

  const { progress, titles } = state;

  if (progress.totalSessions === 0) {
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
    <div className="space-y-8">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Phiên luyện tập" value={String(progress.practiceSessions)} />
        <Stat label="Part 1" value={`${progress.part1Sessions} phiên`} />
        <Stat label="Part 2" value={`${progress.part2Sessions} phiên`} />
        <Stat label="Part 3" value={`${progress.part3Sessions} phiên`} />
        <Stat label="Thi thử đầy đủ" value={`${progress.mockTestsCompleted} bài`} />
        <Stat label="Tổng bản ghi" value={String(progress.totalRecordings)} />
        <Stat label="Thời lượng nói TB" value={formatDuration(progress.averageRecordingSeconds)} />
        <Stat label="Thời gian TB mỗi phiên" value={formatDuration(progress.averageSessionSeconds)} />
      </dl>

      <section>
        <h2 className="mb-3 text-lg font-black text-slate-950">Gần đây</h2>
        <ol className="space-y-3">
          {progress.recentSessions.map((session) => (
            <li key={session.attemptId}>
              <Link
                href={`/speaking/sessions/${session.attemptId}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-slate-400"
              >
                <div>
                  <span className="mr-2 rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-bold text-cyan-800">
                    {getLessonKindLabel(session.lessonId)}
                  </span>
                  <span className="text-sm font-bold text-slate-900">{titles[session.lessonId] ?? "Chủ đề Speaking"}</span>
                </div>
                <span className="text-xs text-slate-500">
                  {session.recordingCount} bản ghi ·{" "}
                  {session.submittedAt ? new Date(session.submittedAt).toLocaleDateString("vi-VN") : "—"}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <dt className="text-xs font-black uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-xl font-black text-slate-950">{value}</dd>
    </div>
  );
}
