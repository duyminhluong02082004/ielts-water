"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductShell } from "../layout/ProductShell";
import { useAccount } from "../auth/AccountProvider";
import { listAttempts, type AttemptResource } from "../../lib/api/attemptsClient";
import { countWords } from "../../lib/writing/wordCount";
import { formatTimer } from "../../lib/reading-exam/timerUtils";
import { getFriendlyLessonTitle, getLessonTaskFromId, getTaskLabel } from "./writingLabels";

// Cross-prompt history — every essay this learner has submitted, across
// every prompt, newest first. Distinct from WritingSubmissionsPage, which is
// deliberately per-prompt only ("how did I do THIS one before"); this page
// answers "what have I written, in total" (see that file's own comment on
// why a cross-prompt view was deferred to PROG-01).
type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ready"; items: AttemptResource[]; nextCursor: string | null };

function essayWordCount(attempt: AttemptResource): number {
  const essay = attempt.responses.find((response) => response.responseType === "ESSAY");
  return countWords(essay?.userAnswer ?? "");
}

export function WritingHistoryPage() {
  const { state: accountState } = useAccount();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (accountState.status !== "signed-in") return;

    let cancelled = false;
    void listAttempts({ skill: "WRITING", status: "SUBMITTED" }).then((result) => {
      if (cancelled) return;
      setState(
        result.ok ? { kind: "ready", items: result.items, nextCursor: result.nextCursor } : { kind: "error" },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [accountState.status]);

  async function loadMore() {
    if (state.kind !== "ready" || !state.nextCursor) return;
    setLoadingMore(true);
    const result = await listAttempts({ skill: "WRITING", status: "SUBMITTED", cursor: state.nextCursor });
    setLoadingMore(false);
    if (result.ok) {
      setState({ kind: "ready", items: [...state.items, ...result.items], nextCursor: result.nextCursor });
    }
  }

  return (
    <ProductShell>
      <div className="min-h-screen bg-slate-50 text-slate-950">
      <div className="mx-auto max-w-4xl px-5 py-10">
        <header className="mb-8">
          <p className="text-sm font-black uppercase tracking-[0.22em] text-cyan-700">IELTS Water Writing</p>
          <h1 className="mt-3 text-4xl font-black tracking-tight text-slate-950 md:text-5xl">Lịch sử bài viết</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">
            Toàn bộ bài bạn đã nộp, từ mọi đề. Bài lưu trên tài khoản của bạn thì hiện ở đây; bài chỉ
            lưu trong máy (khi chưa đăng nhập) thì xem trong lịch sử của từng đề.
          </p>
        </header>

        {accountState.status === "loading" ? <p className="text-sm text-slate-500">Đang tải…</p> : null}

        {accountState.status === "signed-out" ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">Đăng nhập để xem lịch sử bài viết trên tài khoản của bạn.</p>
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
          <p className="text-sm text-rose-700">Không thể tải lịch sử. Hãy thử lại.</p>
        ) : null}

        {state.kind === "ready" && state.items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <p className="text-sm text-slate-600">Bạn chưa nộp bài viết nào.</p>
            <Link
              href="/writing"
              className="mt-4 inline-flex rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
            >
              Bắt đầu viết
            </Link>
          </div>
        ) : null}

        {state.kind === "ready" && state.items.length > 0 ? (
          <>
            <ol className="space-y-3">
              {state.items.map((attempt) => (
                <li key={attempt.id}>
                  <Link
                    href={`/writing/${attempt.contentRef.lessonId}/submissions/${attempt.id}`}
                    className="block rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-400"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="mr-2 rounded-full bg-cyan-50 px-2.5 py-1 text-xs font-semibold text-cyan-800">
                          {getTaskLabel(getLessonTaskFromId(attempt.contentRef.lessonId))}
                        </span>
                        <span className="text-sm font-medium text-slate-900">
                          {getFriendlyLessonTitle(attempt.contentRef.lessonId)}
                        </span>
                      </div>
                      <span className="text-xs text-slate-500">
                        {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleString("vi-VN") : "—"}
                      </span>
                    </div>
                    <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600">
                      <div className="flex gap-1">
                        <dt className="text-slate-400">Số từ:</dt>
                        <dd>{essayWordCount(attempt)}</dd>
                      </div>
                      <div className="flex gap-1">
                        <dt className="text-slate-400">Thời gian viết:</dt>
                        <dd>{formatTimer(attempt.timeSpentSeconds ?? 0)}</dd>
                      </div>
                    </dl>
                  </Link>
                </li>
              ))}
            </ol>

            {state.nextCursor ? (
              <button
                type="button"
                onClick={() => void loadMore()}
                disabled={loadingMore}
                className="mt-6 w-full rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-medium text-slate-700 hover:border-slate-400 disabled:opacity-60"
              >
                {loadingMore ? "Đang tải…" : "Xem thêm"}
              </button>
            ) : null}
          </>
        ) : null}
      </div>
      </div>
    </ProductShell>
  );
}
