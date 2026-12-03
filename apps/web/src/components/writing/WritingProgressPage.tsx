"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { getWritingProgress, type WritingProgress } from "../../lib/api/writingContentClient";
import { formatTimer } from "../../lib/reading-exam/timerUtils";
import { getFriendlyLessonTitle, getLessonTaskFromId, getTaskLabel } from "./writingLabels";

// PROG-01 — cross-prompt Writing progress. Only facts the product actually
// has: how many essays, of which task, how many words and how long they
// took on average, and the most recent few. No score, no band, no "you are
// improving" (WRT-01 §6.4 applies here exactly as it does on the Review
// screen — an aggregate of no-score facts is still no score).
type LoadState = { kind: "loading" } | { kind: "error" } | { kind: "ready"; progress: WritingProgress };

export function WritingProgressPage() {
  const { state: accountState } = useAccount();
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  useEffect(() => {
    if (accountState.status !== "signed-in") return;

    let cancelled = false;
    void getWritingProgress().then((result) => {
      if (cancelled) return;
      setState(result.ok ? { kind: "ready", progress: result.progress } : { kind: "error" });
    });
    return () => {
      cancelled = true;
    };
  }, [accountState.status]);

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto max-w-4xl px-5 py-10">
        <header className="mb-8">
          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">IELTS Water Writing</p>
          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-5xl">Tiến độ luyện viết</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">
            Những gì bạn đã làm, không phải điểm số. Ở đây chỉ có số liệu về việc luyện tập; nhận xét
            và band ước tính từ AI cho từng bài nằm ở trang xem lại của bài đó.
          </p>
        </header>

        {accountState.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}

        {accountState.status === "signed-out" ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">Đăng nhập để xem tiến độ luyện viết của bạn.</p>
            <Link
              href="/writing"
              className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            >
              Về danh sách đề
            </Link>
          </div>
        ) : null}

        {accountState.status === "signed-in" && state.kind === "loading" ? (
          <p className="text-sm text-slate-500">Đang tải…</p>
        ) : null}

        {accountState.status === "signed-in" && state.kind === "error" ? (
          <p className="text-sm text-rose-700">Không thể tải tiến độ. Hãy thử lại.</p>
        ) : null}

        {accountState.status === "signed-in" && state.kind === "ready" ? (
          <>
            {state.progress.totalSubmitted === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <p className="text-sm text-slate-600">Bạn chưa nộp bài viết nào.</p>
                <Link
                  href="/writing"
                  className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
                >
                  Bắt đầu viết
                </Link>
              </div>
            ) : (
              <>
                <dl className="mb-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <Stat label="Đã nộp" value={String(state.progress.totalSubmitted)} />
                  <Stat label="Task 1" value={String(state.progress.task1Completed)} />
                  <Stat label="Task 2" value={String(state.progress.task2Completed)} />
                  <Stat
                    label="Trung bình số từ"
                    value={state.progress.averageWordCount !== null ? String(state.progress.averageWordCount) : "—"}
                  />
                </dl>

                <div className="mb-10 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-900">Gần đây</h2>
                  <Link href="/writing/history" className="text-sm font-medium text-cyan-700 hover:text-cyan-800">
                    Xem toàn bộ lịch sử →
                  </Link>
                </div>

                <ol className="space-y-3">
                  {state.progress.recentSubmissions.map((row) => (
                    <li key={row.attemptId}>
                      <Link
                        href={`/writing/${row.lessonId}/submissions/${row.attemptId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-400"
                      >
                        <div>
                          <span className="mr-2 rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800">
                            {getTaskLabel(getLessonTaskFromId(row.lessonId))}
                          </span>
                          <span className="text-sm font-medium text-slate-900">
                            {getFriendlyLessonTitle(row.lessonId)}
                          </span>
                        </div>
                        <span className="text-xs text-slate-500">
                          {row.submittedAt ? new Date(row.submittedAt).toLocaleString("vi-VN") : "—"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>

                {state.progress.averageTimeSpentSeconds !== null ? (
                  <p className="mt-6 text-xs text-slate-500">
                    Thời gian viết trung bình: {formatTimer(state.progress.averageTimeSpentSeconds)}.
                  </p>
                ) : null}
              </>
            )}
          </>
        ) : null}
      </div>
      </div>
    </ProductShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1 text-2xl font-bold text-slate-900">{value}</dd>
    </div>
  );
}
